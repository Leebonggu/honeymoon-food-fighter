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

    const filePath = path.join(resultsDir, latestFile);
    const data = await fs.readFile(filePath, 'utf-8');
    const places = JSON.parse(data);

    console.log(`Found ${places.length} places`);

    // Export to sheets
    await exportToSheets(places, 'Sydney', {});

    console.log('Export completed!');
  } catch (error) {
    console.error('Export failed:', error);
  }
}

exportLatest();
