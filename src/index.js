#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { crawlGoogleMaps } from './crawlers/google.js';
import { scoreAndSortPlaces } from './scorers/weighted.js';
import { exportToSheets } from './exporters/sheets.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Categories mapping
const CATEGORIES = {
  restaurant: 'RESTAURANT',
  pub: 'PUB',
  cafe: 'CAFE',
  all: 'ALL'
};

/**
 * Load city configuration
 * @param {string} cityKey - City key (sydney, auckland, queenstown)
 * @returns {Object} - City configuration
 */
async function loadCityConfig(cityKey) {
  const configPath = path.join(__dirname, '../config/cities.json');
  const configData = await fs.readFile(configPath, 'utf-8');
  const config = JSON.parse(configData);

  if (!config[cityKey]) {
    throw new Error(`City "${cityKey}" not found in config`);
  }

  return config[cityKey];
}

/**
 * Save results to JSON file
 * @param {Array} places - Places data
 * @param {string} city - City name
 * @param {string} category - Category
 */
async function saveResults(places, city, category) {
  const resultsDir = path.join(__dirname, '../data/results');
  await fs.mkdir(resultsDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${city}-${category}-${timestamp}.json`;
  const filepath = path.join(resultsDir, filename);

  await fs.writeFile(filepath, JSON.stringify(places, null, 2));

  console.log(chalk.gray(`\n✓ Results saved to: ${filename}`));
  return filepath;
}

/**
 * Main crawl function
 */
async function crawl(options) {
  const { city, category, limit: userLimit, export: shouldExport } = options;

  console.log(chalk.bold.cyan('\n🍽️  Food Crawler Starting...\n'));

  try {
    // Load city config
    const spinner = ora('Loading configuration...').start();
    const cityConfig = await loadCityConfig(city);
    const limit = userLimit || cityConfig.defaultLimit || 20;
    spinner.succeed(chalk.green(`Configuration loaded for ${cityConfig.name} (limit: ${limit} per area)`));

    // Determine categories to crawl
    const categoriesToCrawl = category === 'all'
      ? ['restaurant', 'pub', 'cafe']
      : [category];

    const allPlaces = [];

    for (const cat of categoriesToCrawl) {
      console.log(chalk.bold.yellow(`\n📍 Crawling ${cat}s in ${cityConfig.name}...\n`));

      const crawlSpinner = ora(`Searching Google Maps...`).start();

      const places = await crawlGoogleMaps({
        city: cityConfig.name,
        searchAreas: cityConfig.searchAreas,
        category: cat,
        limit: limit,
        crawlDelay: parseInt(process.env.CRAWL_DELAY_MS || '2000'),
        maxReviews: parseInt(process.env.MAX_REVIEWS_PER_PLACE || '20'),
        headless: process.env.HEADLESS !== 'false',
        parallel: false // Sequential to avoid Google rate limiting
      });

      crawlSpinner.succeed(chalk.green(`Found ${places.length} ${cat}s`));

      // Add category and city to each place (area already set by crawler)
      const categorizedPlaces = places.map(place => ({
        ...place,
        category: CATEGORIES[cat],
        city: cityConfig.name
      }));

      allPlaces.push(...categorizedPlaces);
    }

    // Calculate weighted scores and sort
    console.log(chalk.bold.yellow('\n📊 Calculating weighted scores...\n'));
    const scoredPlaces = scoreAndSortPlaces(allPlaces);

    // Display top results
    displayTopResults(scoredPlaces, 10);

    // Save to JSON
    await saveResults(scoredPlaces, city, category);

    // Export to Google Sheets
    if (shouldExport) {
      console.log(chalk.bold.yellow('\n📤 Exporting to Google Sheets...\n'));
      await exportToSheets(scoredPlaces, cityConfig.name);
    }

    console.log(chalk.bold.green('\n✨ Crawling completed successfully!\n'));
  } catch (error) {
    console.error(chalk.red(`\n❌ Error: ${error.message}\n`));
    process.exit(1);
  }
}

/**
 * Display top results in console
 * @param {Array} places - Sorted places
 * @param {number} count - Number to display
 */
function displayTopResults(places, count) {
  console.log(chalk.bold.cyan(`\n🏆 Top ${count} Places:\n`));

  places.slice(0, count).forEach((place, index) => {
    console.log(
      chalk.bold.white(`${index + 1}. ${place.name}`) +
      chalk.gray(` (${place.category})`)
    );
    console.log(
      chalk.yellow(`   ⭐ ${place.rating}`) +
      chalk.gray(` | ${place.reviewCount} reviews`) +
      chalk.cyan(` | Score: ${place.weightedScore}`)
    );
    console.log(chalk.gray(`   ${place.address}\n`));
  });
}

/**
 * Extract area from address based on search areas
 * @param {string} address - Full address
 * @param {string[]} searchAreas - List of search areas
 * @returns {string} - Matched area or extracted area
 */
function extractArea(address, searchAreas) {
  if (!address) return 'Unknown';

  // Check if any search area is in the address
  for (const area of searchAreas) {
    if (address.includes(area)) {
      return area;
    }
  }

  // Fall back to extracting from address
  const parts = address.split(',');
  if (parts.length >= 2) {
    return parts[1].trim();
  }

  return parts[0].trim();
}

// CLI Setup
const program = new Command();

program
  .name('syd-food-crawler')
  .description('Food crawler and ranking system for Sydney, Auckland, and Queenstown')
  .version('1.0.0');

program
  .command('crawl')
  .description('Crawl and rank food places')
  .option('-c, --city <city>', 'City to crawl (sydney, auckland, queenstown)', 'sydney')
  .option('-t, --category <category>', 'Category (restaurant, pub, cafe, all)', 'all')
  .option('-l, --limit <number>', 'Max results per area', '20')
  .option('-e, --export', 'Export to Google Sheets', false)
  .action(async (options) => {
    await crawl(options);
  });

program.parse();
