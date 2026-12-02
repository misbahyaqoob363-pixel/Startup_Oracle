// frontend/screenshot.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  const page = await context.newPage();

  console.log("Navigating to http://localhost:3000...");
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  // Fill in the pitch
  const ideaText = "AI automated cold storage supply chain aggregator for mango and citrus orchards in Sargodha connecting growers with exporters";
  await page.fill('textarea', ideaText);

  // Click 'Add more details (optional)' to inspect details
  const detailsBtn = page.locator('text=Add more details (optional)');
  if (await detailsBtn.isVisible()) {
    await detailsBtn.click();
  }

  // Ensure 'Use Live Research' is checked
  const checkbox = page.locator('input[type="checkbox"]');
  if (await checkbox.isVisible({ timeout: 5000 }).catch(() => false)) {
    await checkbox.check({ force: true });
    console.log("Checked 'Use Live Research' toggle.");
  } else {
    // try clicking the toggle container
    await page.click('text=Use Live Research');
    console.log("Clicked 'Use Live Research' text.");
  }

  // Click Submit
  console.log("Submitting analysis form...");
  await page.click('button[type="submit"]');

  // Wait for redirect to /analysis
  console.log("Waiting for /analysis navigation...");
  await page.waitForURL('**/analysis', { timeout: 60000 });

  // Wait for the report elements to render
  await page.waitForSelector('text=Sector:', { timeout: 15000 });
  console.log("Analysis page loaded.");

  // Click on 'Market & Competitors' tab
  const marketTab = page.locator('button:has-text("Market & Competitors")');
  await marketTab.click();
  console.log("Switched to 'Market & Competitors' tab.");

  // Wait for Competitor & Sources section
  await page.waitForSelector('text=Research Sources', { timeout: 10000 });

  const artifactDir = "C:\\Users\\misba\\.gemini\\antigravity\\brain\\f941310e-779d-4c85-8d0f-24a70b7d5feb";
  const screenshotPath = path.join(artifactDir, "sources_screen.png");
  await page.screenshot({ path: screenshotPath, fullPage: true });

  console.log("SCREENSHOT_SAVED_AT:" + screenshotPath);
  await browser.close();
})();
