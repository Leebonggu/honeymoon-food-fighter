import { exportToSheets } from './src/exporters/sheets.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function exportLatest() {
  try {
    // Read latest result file
    const resultsDir = path.join(__dirname, 'data/results');
    const files = await fs.readdir(resultsDir);

    const jsonFiles = files.filter(f => f.endsWith('.json')).sort().reverse();

    if (jsonFiles.length === 0) {
      console.log('No result files found');
      return;
    }

    const latestFile = jsonFiles[0];
    console.log(`Exporting: ${latestFile}`);

    // Extract city name from filename (format: {city}-{category}-{timestamp}.json)
    const cityName = extractCityFromFilename(latestFile);
    console.log(`Detected city: ${cityName}`);

    const filePath = path.join(resultsDir, latestFile);
    const data = await fs.readFile(filePath, 'utf-8');
    const places = JSON.parse(data);

    console.log(`Found ${places.length} places`);

    // Export to sheets
    await exportToSheets(places, cityName, {});

    console.log('Export completed!');
  } catch (error) {
    console.error('Export failed:', error);
  }
}

/**
 * Extract and capitalize city name from filename
 * @param {string} filename - Filename (e.g., 'sydney-all-2025-12-27T12-00-00.json')
 * @returns {string} - Capitalized city name (e.g., 'Sydney')
 */
function extractCityFromFilename(filename) {
  // Extract city from filename pattern: {city}-{category}-{timestamp}.json
  const parts = filename.split('-');
  if (parts.length === 0) return 'Unknown';

  const city = parts[0];

  // Capitalize city name (handle special cases)
  const cityMap = {
    'sydney': 'Sydney',
    'auckland': 'Auckland',
    'queenstown': 'Queenstown',
    'christchurch': 'Christchurch',
    'tekapo': 'Lake Tekapo',
    'wanaka': 'Wanaka',
    'mountcook': 'Mount Cook'
  };

  return cityMap[city.toLowerCase()] || city.charAt(0).toUpperCase() + city.slice(1);
}

exportLatest();
