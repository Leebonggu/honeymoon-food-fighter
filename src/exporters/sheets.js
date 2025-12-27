import { google } from 'googleapis';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Initialize Google Sheets API
 * @returns {Object} - Sheets API instance
 */
function getSheetsAPI() {
  // Clean and format private key
  let privateKey = process.env.GOOGLE_PRIVATE_KEY || '';

  // Remove quotes if present
  privateKey = privateKey.replace(/^["']|["']$/g, '');

  // Replace literal \n with actual newlines
  privateKey = privateKey.replace(/\\n/g, '\n');

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: privateKey,
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  return google.sheets({ version: 'v4', auth });
}

/**
 * Export places to Google Sheets
 * @param {Array} places - Array of place objects
 * @param {string} city - City name
 * @param {Object} options - Export options
 */
export async function exportToSheets(places, city, options = {}) {
  const spreadsheetId = process.env.SPREADSHEET_ID;

  if (!spreadsheetId) {
    console.error('SPREADSHEET_ID not found in environment variables');
    return;
  }

  const sheets = getSheetsAPI();

  try {
    // Prepare data by category
    const allPlaces = places;
    const restaurants = places.filter(p => p.category === 'RESTAURANT');
    const pubs = places.filter(p => p.category === 'PUB');
    const cafes = places.filter(p => p.category === 'CAFE');

    // Create/update sheets
    await updateSheet(sheets, spreadsheetId, `${city} - All`, allPlaces);

    if (restaurants.length > 0) {
      await updateSheet(sheets, spreadsheetId, `${city} - Restaurants`, restaurants);
    }

    if (pubs.length > 0) {
      await updateSheet(sheets, spreadsheetId, `${city} - Pubs`, pubs);
    }

    if (cafes.length > 0) {
      await updateSheet(sheets, spreadsheetId, `${city} - Cafes`, cafes);
    }

    console.log(`\nSuccessfully exported ${places.length} places to Google Sheets!`);
    console.log(`Spreadsheet: https://docs.google.com/spreadsheets/d/${spreadsheetId}`);
  } catch (error) {
    console.error('Error exporting to Google Sheets:', error.message);
  }
}

/**
 * Update or create a sheet with place data
 * @param {Object} sheets - Sheets API instance
 * @param {string} spreadsheetId - Spreadsheet ID
 * @param {string} sheetName - Sheet name
 * @param {Array} places - Array of places
 */
async function updateSheet(sheets, spreadsheetId, sheetName, places) {
  try {
    // Check if sheet exists, create if not
    await ensureSheetExists(sheets, spreadsheetId, sheetName);

    // Clear existing data
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: `${sheetName}!A:L`,
    });

    // Prepare header and rows
    const header = [
      'Rank',
      'Name',
      'Category',
      'Cuisine Type',
      'Search Area',
      'Rating',
      'Reviews',
      'Sentiment',
      'Weighted Score',
      'Price',
      'Address',
      'Google Maps'
    ];

    const rows = places.map((place, index) => [
      index + 1,
      place.name,
      place.category || 'N/A',
      place.cuisineType || 'N/A',
      place.area || 'Unknown',
      place.rating,
      place.reviewCount,
      place.sentimentScore?.toFixed(2) || '0.00',
      place.weightedScore?.toFixed(2) || '0.00',
      '$'.repeat(place.priceLevel || 0) || 'N/A',
      place.address,
      place.googleMapsUrl
    ]);

    // Write data
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A1`,
      valueInputOption: 'RAW',
      resource: {
        values: [header, ...rows],
      },
    });

    // Format header
    await formatHeader(sheets, spreadsheetId, sheetName);

    console.log(`  ✓ Updated sheet: ${sheetName} (${places.length} places)`);
  } catch (error) {
    console.error(`Error updating sheet ${sheetName}:`, error.message);
  }
}

/**
 * Ensure a sheet exists in the spreadsheet
 * @param {Object} sheets - Sheets API instance
 * @param {string} spreadsheetId - Spreadsheet ID
 * @param {string} sheetName - Sheet name
 */
async function ensureSheetExists(sheets, spreadsheetId, sheetName) {
  try {
    const response = await sheets.spreadsheets.get({ spreadsheetId });
    const sheetExists = response.data.sheets.some(
      sheet => sheet.properties.title === sheetName
    );

    if (!sheetExists) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            addSheet: {
              properties: { title: sheetName }
            }
          }]
        }
      });
    }
  } catch (error) {
    console.error(`Error ensuring sheet exists: ${error.message}`);
  }
}

/**
 * Format header row with bold text and background color
 * @param {Object} sheets - Sheets API instance
 * @param {string} spreadsheetId - Spreadsheet ID
 * @param {string} sheetName - Sheet name
 */
async function formatHeader(sheets, spreadsheetId, sheetName) {
  try {
    const response = await sheets.spreadsheets.get({ spreadsheetId });
    const sheet = response.data.sheets.find(
      s => s.properties.title === sheetName
    );

    if (!sheet) return;

    const sheetId = sheet.properties.sheetId;

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      resource: {
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: {
                    red: 0.2,
                    green: 0.2,
                    blue: 0.2,
                  },
                  textFormat: {
                    foregroundColor: {
                      red: 1.0,
                      green: 1.0,
                      blue: 1.0,
                    },
                    bold: true,
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
        ],
      },
    });
  } catch (error) {
    console.error('Error formatting header:', error.message);
  }
}

/**
 * Extract area/neighborhood from address
 * @param {string} address - Full address
 * @returns {string} - Area name
 */
function extractArea(address) {
  if (!address) return 'Unknown';

  const parts = address.split(',');

  // Try to get the neighborhood (usually 2nd or 3rd part)
  if (parts.length >= 2) {
    return parts[1].trim();
  }

  return parts[0].trim();
}
