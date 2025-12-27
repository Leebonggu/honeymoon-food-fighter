import puppeteer from 'puppeteer';

async function test() {
  console.log('Starting puppeteer test...');

  try {
    const browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    });

    console.log('Browser launched successfully');

    const page = await browser.newPage();
    console.log('New page created');

    await page.goto('https://www.google.com', { waitUntil: 'networkidle2', timeout: 30000 });
    console.log('Navigated to Google');

    const title = await page.title();
    console.log('Page title:', title);

    await browser.close();
    console.log('Test completed successfully!');
  } catch (error) {
    console.error('Test failed:', error);
  }
}

test();
