import puppeteer from 'puppeteer';
import crypto from 'crypto';
import { analyzeReviews } from '../analyzers/sentiment.js';

/**
 * Delay execution
 * @param {number} ms - Milliseconds to wait
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Print failure summary
 * @param {Object} failureLog - Failure log object
 * @param {number} totalAreas - Total number of areas searched
 * @param {number} successfulPlaces - Number of successfully scraped places
 */
function printFailureSummary(failureLog, totalAreas, successfulPlaces) {
  console.log('\n' + '='.repeat(60));
  console.log('📊 CRAWLING SUMMARY');
  console.log('='.repeat(60));

  // Areas summary
  console.log(`\n🏙️  Areas:`);
  console.log(`   Total searched: ${totalAreas}`);
  console.log(`   Failed: ${failureLog.areas.length}`);
  if (failureLog.areas.length > 0) {
    console.log(`   Failed areas:`);
    failureLog.areas.forEach(area => {
      console.log(`     - ${area.area}: ${area.reason}`);
    });
  }

  // Places summary
  const totalAttempted = successfulPlaces + failureLog.places.length;
  const successRate = totalAttempted > 0 ? ((successfulPlaces / totalAttempted) * 100).toFixed(1) : 0;

  console.log(`\n🏪 Places:`);
  console.log(`   Successful: ${successfulPlaces}`);
  console.log(`   Failed: ${failureLog.places.length}`);
  console.log(`   Success rate: ${successRate}%`);

  if (failureLog.places.length > 0) {
    console.log(`   Failed places (showing first 10):`);
    failureLog.places.slice(0, 10).forEach((place, idx) => {
      const areaInfo = place.area ? `[${place.area}] ` : '';
      console.log(`     ${idx + 1}. ${areaInfo}${place.reason}`);
      if (place.url) {
        console.log(`        URL: ${place.url.substring(0, 80)}...`);
      }
    });
    if (failureLog.places.length > 10) {
      console.log(`     ... and ${failureLog.places.length - 10} more`);
    }
  }

  // Reviews summary
  console.log(`\n💬 Reviews:`);
  console.log(`   Failed to extract: ${failureLog.reviews.length}`);
  if (failureLog.reviews.length > 0 && failureLog.reviews.length <= 10) {
    console.log(`   Places with review extraction failures:`);
    failureLog.reviews.forEach(review => {
      console.log(`     - ${review.place}: ${review.reason}`);
    });
  } else if (failureLog.reviews.length > 10) {
    console.log(`   (Too many to display individually)`);
  }

  console.log('\n' + '='.repeat(60) + '\n');
}

/**
 * Generate unique ID for a place
 * @param {string} name - Place name
 * @param {string} address - Place address
 * @returns {string} - Hash ID
 */
function generatePlaceId(name, address) {
  return crypto.createHash('md5').update(`${name}-${address}`).digest('hex');
}

/**
 * Crawl Google Maps for places
 * @param {Object} options - Crawl options
 * @param {string} options.city - City name
 * @param {string[]} options.searchAreas - Array of search areas
 * @param {string} options.category - Category (restaurant/pub/cafe)
 * @param {number} options.limit - Max results per area
 * @param {number} options.crawlDelay - Delay between requests
 * @param {number} options.maxReviews - Max reviews to collect per place
 * @returns {Promise<Array>} - Array of place objects
 */
export async function crawlGoogleMaps(options) {
  const {
    city,
    searchAreas,
    category = 'restaurant',
    limit = 20,
    crawlDelay = 2000,
    maxReviews = 20,
    headless = true,
    parallel = true
  } = options;

  const browser = await puppeteer.launch({
    headless: headless ? 'new' : false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920x1080'
    ],
    protocolTimeout: 60000
  });

  let places = [];
  const failureLog = {
    areas: [],
    places: [],
    reviews: []
  };

  try {
    if (parallel) {
      // Parallel processing for all search areas
      console.log(`🔄 Searching ${searchAreas.length} areas in parallel...`);

      const searchPromises = searchAreas.map(area =>
        searchArea(browser, `${category}s in ${area}, ${city}`, limit, crawlDelay, maxReviews, area, failureLog)
      );

      const results = await Promise.all(searchPromises);
      places = results.flat();
    } else {
      // Sequential processing (original)
      for (const area of searchAreas) {
        console.log(`Searching in ${area}...`);

        const searchQuery = `${category}s in ${area}, ${city}`;
        const areaPlaces = await searchArea(browser, searchQuery, limit, crawlDelay, maxReviews, area, failureLog);

        places.push(...areaPlaces);

        await delay(crawlDelay);
      }
    }
  } finally {
    await browser.close();
  }

  // Remove duplicates based on ID
  const uniquePlaces = Array.from(
    new Map(places.map(place => [place.id, place])).values()
  );

  console.log(`✅ Total unique places found: ${uniquePlaces.length}`);

  // Print failure summary
  printFailureSummary(failureLog, searchAreas.length, uniquePlaces.length);

  return uniquePlaces;
}

/**
 * Search a specific area on Google Maps
 * @param {Object} browser - Puppeteer browser instance
 * @param {string} searchQuery - Search query
 * @param {number} limit - Max results
 * @param {number} crawlDelay - Delay between requests
 * @param {number} maxReviews - Max reviews per place
 * @returns {Promise<Array>} - Array of places
 */
async function searchArea(browser, searchQuery, limit, crawlDelay, maxReviews, areaName = '', failureLog = null) {
  const page = await browser.newPage();
  const places = [];

  try {
    // Navigate to Google Maps
    await page.goto('https://www.google.com/maps', {
      waitUntil: 'networkidle2',
      timeout: 60000
    });
    await delay(2000);

    // Search
    await page.type('input[name="q"]', searchQuery);
    await page.keyboard.press('Enter');
    await delay(5000); // Increased delay after search

    // Wait for results - try multiple selectors
    const hasResults = await page.waitForSelector('[role="feed"]', { timeout: 20000 })
      .then(() => true)
      .catch(async () => {
        // Try alternative selector
        const altResults = await page.$('[role="main"]').catch(() => null);
        if (altResults) {
          return true;
        }
        console.log(`  ⚠ No results: ${areaName || searchQuery}`);
        if (failureLog) {
          failureLog.areas.push({
            area: areaName,
            query: searchQuery,
            reason: 'No results found'
          });
        }
        return false;
      });

    if (!hasResults) {
      await page.close();
      return [];
    }

    // Scroll to load more results
    await scrollResults(page, limit);

    // Extract place data from search results
    const placeLinks = await page.$$eval('a[href*="/maps/place/"]', (links) => {
      return links
        .map(link => link.href)
        .filter(href => href.includes('/maps/place/'))
        .slice(0, 100); // Get more links
    });

    const targetCount = Math.min(placeLinks.length, limit);
    console.log(`  📍 ${areaName}: Found ${placeLinks.length} places, fetching ${targetCount}...`);

    // Process places sequentially to avoid frame detached errors
    for (let i = 0; i < targetCount; i++) {
      const link = placeLinks[i];
      try {
        const placeData = await scrapePlaceDetails(browser, link, maxReviews, failureLog, areaName);
        if (placeData) {
          console.log(`    [${i + 1}/${targetCount}] ${placeData.name} - ${placeData.rating}⭐`);
          places.push(placeData);
        } else if (failureLog) {
          failureLog.places.push({
            area: areaName,
            url: link,
            index: i + 1,
            reason: 'Failed to scrape place details'
          });
        }
      } catch (error) {
        console.error(`    ✗ Error scraping place ${i + 1}:`, error.message);
        if (failureLog) {
          failureLog.places.push({
            area: areaName,
            url: link,
            index: i + 1,
            reason: error.message
          });
        }
      }
      await delay(1000); // Small delay between each place
    }

    console.log(`  ✓ ${areaName}: Completed ${places.length} places`);
  } catch (error) {
    console.error(`  ✗ Error searching ${areaName}:`, error.message);
    if (failureLog) {
      failureLog.areas.push({
        area: areaName,
        query: searchQuery,
        reason: error.message
      });
    }
  } finally {
    try {
      if (page && !page.isClosed()) {
        await page.close();
      }
    } catch (err) {
      // Ignore close errors
    }
  }

  return places;
}

/**
 * Scroll results panel to load more places
 * @param {Object} page - Puppeteer page
 * @param {number} targetCount - Target number of results
 */
async function scrollResults(page, targetCount) {
  const scrollableSelector = '[role="feed"]';

  for (let i = 0; i < 5; i++) {
    await page.evaluate((selector) => {
      const element = document.querySelector(selector);
      if (element) {
        element.scrollTop = element.scrollHeight;
      }
    }, scrollableSelector);

    await delay(1500);
  }
}

/**
 * Scrape details from a place page
 * @param {Object} browser - Puppeteer browser
 * @param {string} url - Place URL
 * @param {number} maxReviews - Max reviews to collect
 * @param {Object} failureLog - Failure log object
 * @param {string} areaName - Name of the search area
 * @returns {Promise<Object>} - Place data
 */
async function scrapePlaceDetails(browser, url, maxReviews, failureLog = null, areaName = '') {
  const page = await browser.newPage();

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Wait for main content to load
    await page.waitForSelector('h1', { timeout: 10000 }).catch(() => {});
    await delay(3000); // Wait for dynamic content

    // Extract basic info
    const placeData = await page.evaluate(() => {
      // Name
      const nameEl = document.querySelector('h1');
      const name = nameEl ? nameEl.textContent.trim() : 'Unknown';

      // Rating - try multiple selectors
      let rating = 0;
      let reviewCount = 0;

      // DEBUG: Get all text from page
      const pageText = document.body.innerText;
      const debugText = pageText.substring(0, 2000);

      // Method 1: Search for rating pattern in all text
      const ratingPattern = /(\d\.\d)\s*별/; // Korean: "X.X 별"
      const ratingMatch = pageText.match(ratingPattern);
      if (ratingMatch) {
        rating = parseFloat(ratingMatch[1]);
      }

      // Method 2: English pattern
      if (rating === 0) {
        const engRatingPattern = /(\d\.\d)\s*stars?/i;
        const engMatch = pageText.match(engRatingPattern);
        if (engMatch) {
          rating = parseFloat(engMatch[1]);
        }
      }

      // Method 3: Look for aria-label
      const ariaElements = Array.from(document.querySelectorAll('[aria-label]'));
      for (const el of ariaElements) {
        const label = el.getAttribute('aria-label') || '';
        if (label.includes('stars') || label.includes('별')) {
          const match = label.match(/(\d\.\d)/);
          if (match) {
            rating = parseFloat(match[1]);
            break;
          }
        }
      }

      // Review count - Try multiple patterns
      // Pattern 1: Korean "리뷰 X개" or "리뷰 X,XXX개"
      const koreanReviewPattern = /([\d,]+)\s*(?:개의\s*)?리뷰|리뷰\s*([\d,]+)\s*개/;
      const koreanMatch = pageText.match(koreanReviewPattern);
      if (koreanMatch) {
        const count = koreanMatch[1] || koreanMatch[2];
        reviewCount = parseInt(count.replace(/,/g, ''));
      }

      // Pattern 2: English "(X reviews)" or "X reviews"
      if (reviewCount === 0) {
        const engReviewPattern = /\(?([\d,]+)\s*reviews?\)?/i;
        const engMatch = pageText.match(engReviewPattern);
        if (engMatch) {
          reviewCount = parseInt(engMatch[1].replace(/,/g, ''));
        }
      }

      // Pattern 3: Look at buttons with "reviews" text
      if (reviewCount === 0) {
        const buttons = Array.from(document.querySelectorAll('button'));
        for (const button of buttons) {
          const text = button.textContent || '';
          const match = text.match(/([\d,]+)\s*(?:reviews?|리뷰)/i);
          if (match) {
            reviewCount = parseInt(match[1].replace(/,/g, ''));
            break;
          }
        }
      }

      // Address
      let address = '';
      const addressEl = document.querySelector('[data-item-id="address"]');
      if (addressEl) {
        address = addressEl.textContent.trim();
      } else {
        // Try alternative selector
        const addressButtons = Array.from(document.querySelectorAll('button[data-item-id*="address"]'));
        if (addressButtons.length > 0) {
          address = addressButtons[0].textContent.trim();
        }
      }

      // Price level
      let priceLevel = 0;
      const priceEl = document.querySelector('[aria-label*="Price"]');
      if (priceEl) {
        const priceText = priceEl.getAttribute('aria-label') || '';
        priceLevel = (priceText.match(/\$/g) || []).length;
      }

      // Category/Type - try multiple selectors
      let cuisineType = '';
      const categoryEl = document.querySelector('button[jsaction*="category"]');
      if (categoryEl) {
        cuisineType = categoryEl.textContent.trim();
      } else {
        // Try finding category in button elements
        const categoryButtons = Array.from(document.querySelectorAll('button'))
          .filter(btn => {
            const text = btn.textContent.trim();
            return text && text.length < 50 && !text.includes('reviews');
          });
        if (categoryButtons.length > 0) {
          cuisineType = categoryButtons[0].textContent.trim();
        }
      }

      return {
        name,
        rating,
        reviewCount,
        address,
        priceLevel,
        cuisineType,
        debugText // Remove this after debugging
      };
    });

    // Remove debug text before returning
    delete placeData.debugText;

    // Skip review extraction if not needed (user doesn't require it)
    const reviews = [];
    const sentimentScore = 0;

    // Generate ID
    const id = generatePlaceId(placeData.name, placeData.address);

    return {
      id,
      ...placeData,
      area: areaName,
      googleMapsUrl: url,
      reviews,
      sentimentScore,
      crawledAt: new Date().toISOString(),
      source: 'google'
    };
  } catch (error) {
    console.error(`Error scraping ${url}:`, error.message);
    if (failureLog) {
      failureLog.places.push({
        url,
        reason: `Scraping error: ${error.message}`
      });
    }
    return null;
  } finally {
    try {
      if (page && !page.isClosed()) {
        await page.close();
      }
    } catch (err) {
      // Ignore close errors
    }
  }
}

/**
 * Extract review texts from a place page
 * @param {Object} page - Puppeteer page
 * @param {number} maxReviews - Max reviews to extract
 * @returns {Promise<string[]>} - Array of review texts
 */
async function extractReviews(page, maxReviews, failureLog = null, placeName = '') {
  try {
    // Click on reviews tab if present
    const reviewsButtonSelector = 'button[aria-label*="Reviews"]';
    const reviewsButton = await page.$(reviewsButtonSelector);

    if (reviewsButton) {
      await reviewsButton.click();
      await delay(2000);
    }

    // Scroll to load reviews
    await scrollReviews(page, maxReviews);

    // Extract review texts
    const reviews = await page.$$eval('[data-review-id]', (elements) => {
      return elements
        .map(el => {
          const textEl = el.querySelector('[class*="review-text"]') ||
                        el.querySelector('[class*="text"]') ||
                        el.querySelector('span[lang]');
          return textEl ? textEl.textContent.trim() : '';
        })
        .filter(text => text.length > 10); // Filter out empty or very short reviews
    });

    if (reviews.length === 0 && failureLog) {
      failureLog.reviews.push({
        place: placeName,
        reason: 'No reviews found'
      });
    }

    return reviews.slice(0, maxReviews);
  } catch (error) {
    console.error('Error extracting reviews:', error.message);
    if (failureLog) {
      failureLog.reviews.push({
        place: placeName,
        reason: `Review extraction error: ${error.message}`
      });
    }
    return [];
  }
}

/**
 * Scroll reviews section to load more
 * @param {Object} page - Puppeteer page
 * @param {number} targetCount - Target review count
 */
async function scrollReviews(page, targetCount) {
  const scrollableSelector = '[role="feed"]';

  for (let i = 0; i < 3; i++) {
    await page.evaluate((selector) => {
      const element = document.querySelector(selector);
      if (element) {
        element.scrollTop = element.scrollHeight;
      }
    }, scrollableSelector);

    await delay(1000);
  }
}
