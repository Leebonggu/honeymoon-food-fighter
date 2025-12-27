# Food Crawler & Ranking System

Automated food place crawler and ranking system for Sydney, Auckland, and Queenstown. Collects restaurant, pub, and cafe data from Google Maps, performs sentiment analysis on reviews, and ranks places using a weighted scoring algorithm.

## Features

- **Multi-City Support**: Sydney (AU), Auckland & Queenstown (NZ)
- **Smart Crawling**: Puppeteer-based Google Maps scraper
- **Sentiment Analysis**: Analyzes review sentiment using natural language processing
- **Weighted Scoring**: Combines rating (50%), review count (30%), and sentiment (20%)
- **Google Sheets Export**: Automatically organizes results in spreadsheets
- **CLI Interface**: Easy-to-use command line interface

## Installation

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env
```

## Configuration

### 1. Environment Variables

Edit `.env` with your Google Sheets API credentials:

```env
# Google Sheets API
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
SPREADSHEET_ID=your-spreadsheet-id

# Crawling Settings
CRAWL_DELAY_MS=2000
MAX_REVIEWS_PER_PLACE=20
HEADLESS=true
```

### 2. Google Sheets Setup

1. Create a Google Cloud project
2. Enable Google Sheets API
3. Create a service account
4. Download credentials JSON
5. Copy email and private key to `.env`
6. Create a spreadsheet and share it with the service account email

### 3. City Configuration

Cities are configured in `config/cities.json`. Add or modify cities as needed:

```json
{
  "sydney": {
    "name": "Sydney",
    "country": "Australia",
    "searchAreas": ["Sydney CBD", "Circular Quay", ...],
    "searchRadius": "2km"
  }
}
```

## Usage

### Basic Commands

```bash
# Crawl Sydney restaurants (default)
npm run crawl

# Crawl specific city
npm run crawl -- crawl --city auckland

# Crawl specific category
npm run crawl -- crawl --city sydney --category cafe

# Crawl all categories
npm run crawl -- crawl --city queenstown --category all

# Limit results per area
npm run crawl -- crawl --city sydney --limit 10

# Export to Google Sheets
npm run crawl -- crawl --city sydney --export
```

### Categories

- `restaurant` - Restaurants and dining establishments
- `pub` - Pubs and bars
- `cafe` - Cafes and brunch spots
- `all` - All categories combined

## Project Structure

```
syd-food/
├── config/
│   └── cities.json          # City configurations
├── src/
│   ├── index.js             # Main CLI entry point
│   ├── crawlers/
│   │   └── google.js        # Google Maps crawler
│   ├── analyzers/
│   │   └── sentiment.js     # Sentiment analysis
│   ├── scorers/
│   │   └── weighted.js      # Weighted scoring algorithm
│   └── exporters/
│       └── sheets.js        # Google Sheets exporter
├── data/
│   └── results/             # Crawl results (JSON)
├── .env                     # Environment variables
└── package.json
```

## Scoring Algorithm

The weighted score combines three factors:

```javascript
weightedScore = (rating × 0.5) + (log10(reviewCount) × 0.3) + (sentiment × 0.2)
```

**Normalization:**
- Rating: Divided by 5 (max rating)
- Review Count: Logarithmic scale for fair comparison
- Sentiment: Mapped from -1~1 to 0~1 range

**Example:**

| Place | Rating | Reviews | Sentiment | Final Score |
|-------|--------|---------|-----------|-------------|
| The Grounds | 4.6 | 12,453 | 0.82 | 0.91 |
| Aria | 4.7 | 3,211 | 0.78 | 0.87 |
| Local Cafe | 4.9 | 50 | 0.90 | 0.71 |

## Output

### Console Output

Top 10 results are displayed in the terminal with:
- Rank
- Name & Category
- Rating & Review Count
- Weighted Score
- Address

### JSON Files

Results are saved to `data/results/` with timestamp:
```
sydney-restaurant-2024-03-20T10-30-00.json
```

### Google Sheets

When using `--export`, creates/updates sheets:
- `{City} - All` - All categories combined
- `{City} - Restaurants` - Restaurants only
- `{City} - Pubs` - Pubs only
- `{City} - Cafes` - Cafes only

Each sheet includes: Rank, Name, Category, Cuisine Type, Area, Rating, Reviews, Sentiment, Weighted Score, Price, Address, Google Maps Link

## Important Notes

### Crawling Limitations

- **Rate Limiting**: Google Maps may block excessive requests
- **Delays**: 2-3 second delays between requests are enforced
- **IP Blocking**: Use proxy for large-scale crawling (500+ places/day)
- **robots.txt**: Respects Google's crawling policies

### Legal Considerations

- **Personal Use Only**: Not for commercial redistribution
- **Data Accuracy**: Results are based on crawl time
- **Review Language**: Sentiment analysis optimized for English

## Troubleshooting

### Common Issues

**"SPREADSHEET_ID not found"**
- Ensure `.env` file exists and contains `SPREADSHEET_ID`

**"City not found in config"**
- Check city name spelling in `config/cities.json`

**"Timeout waiting for selector"**
- Google Maps may have changed layout
- Try increasing `CRAWL_DELAY_MS`

**"No results found"**
- Search area may be too specific
- Try broader search terms

## Future Enhancements

- [ ] TripAdvisor crawler integration
- [ ] Korean review sentiment analysis
- [ ] Automated scheduling (weekly updates)
- [ ] Web dashboard UI
- [ ] Price range filtering
- [ ] Operating hours collection
- [ ] Photo scraping and analysis

## Dependencies

- **puppeteer**: Headless browser for crawling
- **sentiment**: Natural language sentiment analysis
- **googleapis**: Google Sheets API integration
- **commander**: CLI framework
- **ora**: Terminal spinners
- **chalk**: Colored console output

## License

MIT

## Contributing

Contributions welcome! Please ensure:
- Code follows existing style
- Add tests for new features
- Update documentation
- Respect crawling ethics and rate limits
