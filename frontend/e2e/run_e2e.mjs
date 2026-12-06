import { chromium, firefox } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:8000';
const PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');
const FIXTURES = path.join(PROJECT_ROOT, 'backend', 'tests', 'fixtures');
const SCREENSHOTS = path.join(PROJECT_ROOT, 'docs', 'qa', 'screenshots');
fs.mkdirSync(SCREENSHOTS, { recursive: true });

async function checkAxe(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );
  if (severe.length > 0) {
    console.error(`Axe violations on ${label}:`, JSON.stringify(severe, null, 2));
  }
  assert.equal(severe.length, 0, `Expected 0 serious/critical axe violations on ${label}, got ${severe.length}`);
}

async function checkLayout(page, width, height, name) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(200);
  const noHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
  );
  assert.ok(noHorizontalOverflow, `Horizontal overflow at ${width}x${height} on ${name}`);
  await page.screenshot({
    path: path.join(SCREENSHOTS, `${name}_${width}x${height}.png`),
    fullPage: true,
  });
}

async function runBrowserSuite(browserType, browserName) {
  console.log(`\n=== Running E2E suite on ${browserName} ===`);
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();

  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('requestfailed', (req) => {
    // Ignore aborted requests on fast navigation
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') {
      failedRequests.push(`${req.url()} (${req.failure()?.errorText})`);
    }
  });

  // 1. Landing & responsive screenshots
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('h1');
  await checkAxe(page, `${browserName}:home`);

  if (browserName === 'chromium') {
    await checkLayout(page, 1440, 900, 'home');
    await checkLayout(page, 1024, 768, 'home');
    await checkLayout(page, 768, 1024, 'home');

    // <768px banner check
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNote = page.getByText(/Best viewed on a larger screen/i);
    assert.ok(await mobileNote.isVisible(), 'Expected <768px note to be visible at 390px');
    await page.screenshot({
      path: path.join(SCREENSHOTS, 'home_390x844.png'),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  // 2. Deep-link refresh & back/forward + Dashboard & History screenshots
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Prediction Distribution');
  await checkAxe(page, `${browserName}:dashboard`);
  if (browserName === 'chromium') await checkLayout(page, 1440, 900, 'dashboard');

  await page.goto(`${BASE_URL}/history`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Analysis History');
  await checkAxe(page, `${browserName}:history`);
  if (browserName === 'chromium') await checkLayout(page, 1440, 900, 'history');

  await page.goto(`${BASE_URL}/model-card`, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Model card');
  await checkAxe(page, `${browserName}:model-card`);
  if (browserName === 'chromium') await checkLayout(page, 1440, 900, 'model_card');

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('text=Model card');

  await page.goto(`${BASE_URL}/about`, { waitUntil: 'networkidle' });
  await checkAxe(page, `${browserName}:about`);
  await page.goBack();
  assert.ok(page.url().includes('/model-card'));

  // 3. Keyboard-only navigation to Scan
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Get Started/i }).first().focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('input[type="file"]', { state: 'attached' });
  await checkAxe(page, `${browserName}:upload`);
  if (browserName === 'chromium') await checkLayout(page, 1440, 900, 'upload');

  // 4. Rejection case (invalid file)
  const badPath = path.join(SCREENSHOTS, '_tmp_bad.txt');
  fs.writeFileSync(badPath, 'not an mri');
  await page.setInputFiles('input[type="file"]', badPath);
  await page.waitForSelector('text=Choose a .nii, .nii.gz, or .png file.');
  fs.unlinkSync(badPath);

  // 5. PNG Happy path + XAI + Delete my data
  await page.setInputFiles('input[type="file"]', path.join(FIXTURES, 'slice_AD.png'));
  await page.waitForSelector('text=detected PNG');
  await page.getByRole('button', { name: /Run screening/i }).click();
  await page.waitForSelector('text=Screening result', { timeout: 60000 });
  await page.waitForSelector('text=not a diagnostic device');
  await checkAxe(page, `${browserName}:results`);
  if (browserName === 'chromium') await checkLayout(page, 1440, 900, 'results');

  // Run Grad-CAM++
  await page.getByRole('button', { name: /Run Grad-CAM\+\+/i }).click();
  await page.waitForSelector('text=Download PNG', { timeout: 60000 });
  if (browserName === 'chromium') {
    await page.getByRole('button', { name: /Side-by-side/i }).click();
    await checkLayout(page, 1440, 900, 'results_xai');
  }

  // Refresh on /scan/:jobId deep link
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('text=Screening result', { timeout: 20000 });

  // Delete my data
  await page.getByRole('button', { name: /Delete my data/i }).click();
  await page.waitForSelector('input[type="file"]', { state: 'attached' });

  // 6. Preprocessed NIfTI (skips preprocessing stepper)
  await page.setInputFiles('input[type="file"]', path.join(FIXTURES, 'preprocessed_AD.nii.gz'));
  await page.waitForSelector('text=detected NIFTI');
  await page.getByRole('button', { name: /Run screening/i }).click();
  await page.waitForSelector('text=Screening result', { timeout: 60000 });
  await page.getByRole('button', { name: /Delete my data/i }).click();

  // 7. Reduced motion check
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  assert.equal(consoleErrors.length, 0, `Console errors on ${browserName}: ${consoleErrors.join('; ')}`);
  assert.equal(failedRequests.length, 0, `Failed requests on ${browserName}: ${failedRequests.join('; ')}`);
  console.log(`=== ${browserName} E2E PASSED ===`);
  await browser.close();
}

await runBrowserSuite(chromium, 'chromium');
await runBrowserSuite(firefox, 'firefox');
