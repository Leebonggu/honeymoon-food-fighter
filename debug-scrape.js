import puppeteer from 'puppeteer';
import fs from 'fs/promises';

async function debug() {
  const browser = await puppeteer.launch({
    headless: false,  // Show browser
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  try {
    // Navigate to a specific restaurant
    const url = 'https://www.google.com/maps/place/Aria+Restaurant+Sydney/';
    console.log('Navigating to:', url);

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log('Page loaded');

    // Wait a bit for dynamic content
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Take screenshot
    await page.screenshot({ path: 'debug-screenshot.png', fullPage: true });
    console.log('Screenshot saved');

    // Get page HTML
    const html = await page.content();
    await fs.writeFile('debug-page.html', html);
    console.log('HTML saved');

    // Try to extract data
    const data = await page.evaluate(() => {
      // Get all text from the page
      const allText = document.body.innerText;

      // Try to find rating
      const h1 = document.querySelector('h1');
      const h1Text = h1 ? h1.textContent : 'no h1';

      // Look for elements with class containing 'rating'
      const ratingElements = Array.from(document.querySelectorAll('[class*="rating"], [class*="Rating"], [class*="star"], [class*="Star"]'))
        .map(el => ({ tag: el.tagName, class: el.className, text: el.textContent.substring(0, 50) }));

      // Look for aria-labels containing "stars"
      const starElements = Array.from(document.querySelectorAll('[aria-label*="star"]'))
        .map(el => ({ tag: el.tagName, aria: el.getAttribute('aria-label'), text: el.textContent.substring(0, 50) }));

      return {
        h1Text,
        ratingElements: ratingElements.slice(0, 5),
        starElements: starElements.slice(0, 5),
        firstHundredChars: allText.substring(0, 500)
      };
    });

    console.log('\n=== Debug Data ===');
    console.log(JSON.stringify(data, null, 2));

    console.log('\n Press Ctrl+C when done inspecting...');
    await new Promise(resolve => setTimeout(resolve, 60000));

  } finally {
    await browser.close();
  }
}

debug().catch(console.error);
