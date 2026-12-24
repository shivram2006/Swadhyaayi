import { chromium } from 'playwright';
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..');
const EVIDENCE_FE = path.join(ROOT, 'testing/reports/evidence/frontend');
const EVIDENCE_RESP = path.join(ROOT, 'testing/reports/evidence/responsive');
const EVIDENCE_A11Y = path.join(ROOT, 'testing/reports/evidence/accessibility');
const OUT_JSON = path.join(ROOT, 'testing/reports/live-audit-playwright.json');

for (const d of [EVIDENCE_FE, EVIDENCE_RESP, EVIDENCE_A11Y]) {
  fs.mkdirSync(d, { recursive: true });
}

function log(msg) {
  const ts = new Date().toISOString().split('T')[1].slice(0, 8);
  console.log(`[${ts}] ${msg}`);
}

async function waitForUrl(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return res.status;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

// Start local Express app (stateless mode without MongoDB connection loop) on 127.0.0.1:5000
process.env.NODE_ENV = 'development';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/swadhyayi';
process.env.REDIS_URL = '';
const { createApp } = require(path.join(ROOT, 'server/dist/app.js'));
const apiServer = createApp().listen(5000, '127.0.0.1');
log('Local Express API (no MongoDB) started on http://127.0.0.1:5000');

// Start Vite preview server for production client/dist on 127.0.0.1:4173
const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
const previewProc = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  cwd: path.join(ROOT, 'client'),
  stdio: ['ignore', 'pipe', 'pipe'],
});

const report = {
  timestamp: new Date().toISOString(),
  mode: 'headed-chromium',
  baseUrl: 'http://127.0.0.1:4173',
  apiUrl: 'http://127.0.0.1:5000',
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  pages: {},
  viewports: [],
  checks: [],
};

function addCheck(id, name, status, detail = '') {
  report.checks.push({ id, name, status, detail });
  log(`${status}: [${id}] ${name}${detail ? ` — ${detail}` : ''}`);
}

try {
  await waitForUrl('http://127.0.0.1:5000/api/v1/health');
  await waitForUrl('http://127.0.0.1:4173/login');
  log('Both API (5000) and Vite preview (4173) are reachable.');

  let browser;
  let actualMode = 'headed';
  try {
    browser = await chromium.launch({ headless: false, slowMo: 80 });
    log('Launched VISIBLE Chromium browser window.');
  } catch (err) {
    actualMode = 'headless-fallback';
    log(`WARNING: Headed launch failed (${err.message}); falling back to headless.`);
    browser = await chromium.launch({ headless: true });
  }
  report.mode = actualMode;

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      report.consoleErrors.push({ url: page.url(), text: txt });
    }
  });
  page.on('pageerror', (err) => {
    report.pageErrors.push({ url: page.url(), text: err.message });
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/auth/login')) {
      report.failedRequests.push({ url: res.url(), status: res.status() });
    }
  });

  // Helper to inspect DOM quality & form a11y
  async function inspectPage(key) {
    const info = await page.evaluate(() => {
      const h1s = Array.from(document.querySelectorAll('h1')).map((el) => el.textContent?.trim());
      const inputs = Array.from(document.querySelectorAll('input, select, textarea')).map((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || '',
        id: el.getAttribute('id') || '',
        name: el.getAttribute('name') || '',
        ariaLabel: el.getAttribute('aria-label') || '',
        hasLabelFor: el.id ? !!document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : false,
      }));
      const missingIdOrName = inputs.filter((i) => !i.id && !i.name);
      const missingLabel = inputs.filter((i) => !i.hasLabelFor && !i.ariaLabel && i.type !== 'hidden');
      const brokenImgs = Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length;
      const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth;
      const loadedFonts = Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => f.family);
      return {
        url: location.href,
        title: document.title,
        lang: document.documentElement.getAttribute('lang') || '',
        h1Count: h1s.length,
        h1Texts: h1s,
        inputCount: inputs.length,
        missingIdOrNameCount: missingIdOrName.length,
        missingIdOrName,
        missingLabelCount: missingLabel.length,
        missingLabel,
        brokenImgs,
        overflowX,
        loadedFonts: [...new Set(loadedFonts)],
      };
    });
    report.pages[key] = info;
    return info;
  }

  // 1. /login page
  log('Opening /login ...');
  await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(EVIDENCE_FE, 'login-desktop-1366.png'), fullPage: true });
  const loginInfo = await inspectPage('login');
  addCheck('FE-01', '/login loads with h1 heading', loginInfo.h1Count >= 1 ? 'PASSED' : 'FAILED', `h1Count=${loginInfo.h1Count}, texts=${JSON.stringify(loginInfo.h1Texts)}`);
  addCheck('FE-02', '/login has document lang attribute', loginInfo.lang ? 'PASSED' : 'FAILED', `lang="${loginInfo.lang}"`);
  addCheck('FE-03', '/login zero broken images', loginInfo.brokenImgs === 0 ? 'PASSED' : 'FAILED', `brokenImgs=${loginInfo.brokenImgs}`);
  addCheck('A11Y-01', '/login form inputs have id/name', loginInfo.missingIdOrNameCount === 0 ? 'PASSED' : 'FAILED', `missing=${loginInfo.missingIdOrNameCount}`);
  addCheck('A11Y-02', '/login form inputs have label/aria-label', loginInfo.missingLabelCount === 0 ? 'PASSED' : 'POTENTIAL ISSUE', `missing=${loginInfo.missingLabelCount}`);
  addCheck('FE-04', 'Self-hosted fonts loaded (no external Google Fonts)', loginInfo.loadedFonts.length > 0 ? 'PASSED' : 'POTENTIAL ISSUE', `fonts=${JSON.stringify(loginInfo.loadedFonts)}`);

  // Test empty submit validation & harmless XSS string input
  log('Testing /login validation and harmless XSS input handling ...');
  const submitBtn = page.locator('button[type="submit"]').first();
  await submitBtn.click();
  await page.waitForTimeout(250);
  await page.locator('input[type="email"], input[name="email"]').first().fill('"><script>window.__xss_test=1</script>');
  await page.locator('input[type="password"]').first().fill('NotARealPass!1');
  await page.waitForTimeout(200);
  const xssExecuted = await page.evaluate(() => Boolean(window.__xss_test));
  addCheck('SEC-FE-01', 'XSS payload in /login email input does not execute', !xssExecuted ? 'PASSED' : 'FAILED', `executed=${xssExecuted}`);
  await page.screenshot({ path: path.join(EVIDENCE_FE, 'login-validation.png'), fullPage: true });

  // Keyboard navigation check (Tab focus visible)
  await page.keyboard.press('Tab');
  const focusedTag = await page.evaluate(() => document.activeElement?.tagName || '');
  addCheck('A11Y-03', 'Keyboard Tab moves focus inside /login', focusedTag && focusedTag !== 'BODY' ? 'PASSED' : 'FAILED', `activeElement=${focusedTag}`);

  // 2. /register-student page
  log('Opening /register-student ...');
  await page.goto('http://127.0.0.1:4173/register-student', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(EVIDENCE_FE, 'register-student.png'), fullPage: true });
  const regStudInfo = await inspectPage('register-student');
  addCheck('FE-05', '/register-student renders with h1', regStudInfo.h1Count >= 1 ? 'PASSED' : 'FAILED', `h1Count=${regStudInfo.h1Count}`);
  addCheck('A11Y-04', '/register-student inputs have id/name', regStudInfo.missingIdOrNameCount === 0 ? 'PASSED' : 'FAILED', `missing=${regStudInfo.missingIdOrNameCount}`);
  addCheck('A11Y-05', '/register-student inputs have label/aria-label', regStudInfo.missingLabelCount === 0 ? 'PASSED' : 'POTENTIAL ISSUE', `missing=${regStudInfo.missingLabelCount}`);

  // 3. /register-institution page
  log('Opening /register-institution ...');
  await page.goto('http://127.0.0.1:4173/register-institution', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(EVIDENCE_FE, 'register-institution.png'), fullPage: true });
  const regInstInfo = await inspectPage('register-institution');
  addCheck('FE-06', '/register-institution renders with h1', regInstInfo.h1Count >= 1 ? 'PASSED' : 'FAILED', `h1Count=${regInstInfo.h1Count}`);
  addCheck('A11Y-06', '/register-institution inputs have id/name', regInstInfo.missingIdOrNameCount === 0 ? 'PASSED' : 'FAILED', `missing=${regInstInfo.missingIdOrNameCount}`);
  addCheck('A11Y-07', '/register-institution inputs have label/aria-label', regInstInfo.missingLabelCount === 0 ? 'PASSED' : 'POTENTIAL ISSUE', `missing=${regInstInfo.missingLabelCount}`);

  // 4. Protected route redirect check
  log('Checking unauthenticated access to /dashboard/student ...');
  await page.goto('http://127.0.0.1:4173/dashboard/student', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  const redirectedUrl = page.url();
  addCheck('SEC-FE-02', 'Unauthenticated /dashboard/student redirects to /login', redirectedUrl.includes('/login') ? 'PASSED' : 'FAILED', `url=${redirectedUrl}`);

  // 5. Unknown route fallback check
  log('Checking unknown route /nonexistent-audit-path ...');
  await page.goto('http://127.0.0.1:4173/nonexistent-audit-path', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  addCheck('FE-07', 'Unknown route redirects cleanly to /login', page.url().includes('/login') ? 'PASSED' : 'FAILED', `url=${page.url()}`);

  // 6. Responsive viewports matrix (6 required sizes)
  const viewports = [
    { name: '360x800', width: 360, height: 800 },
    { name: '390x844', width: 390, height: 844 },
    { name: '768x1024', width: 768, height: 1024 },
    { name: '1024x768', width: 1024, height: 768 },
    { name: '1366x768', width: 1366, height: 768 },
    { name: '1920x1080', width: 1920, height: 1080 },
  ];
  await page.goto('http://127.0.0.1:4173/login', { waitUntil: 'domcontentloaded' });
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    report.viewports.push({ ...vp, ...overflow });
    await page.screenshot({ path: path.join(EVIDENCE_RESP, `login-${vp.name}.png`), fullPage: true });
    addCheck(`RESP-${vp.name}`, `/login has no horizontal overflow at ${vp.name}`, !overflow.hasOverflow ? 'PASSED' : 'FAILED', `scroll=${overflow.scrollWidth}, client=${overflow.clientWidth}`);
  }

  // Also test mobile overflow on /register-student
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('http://127.0.0.1:4173/register-student', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  const regMob = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  await page.screenshot({ path: path.join(EVIDENCE_RESP, 'register-student-360x800.png'), fullPage: true });
  addCheck('RESP-REG-360', '/register-student has no horizontal overflow at 360x800', !regMob.hasOverflow ? 'PASSED' : 'FAILED', `scroll=${regMob.scrollWidth}, client=${regMob.clientWidth}`);

  // Check zero console errors / page errors (note: /auth/institutions may 500 if Mongo offline — capture accurately!)
  addCheck('FE-08', 'Zero uncaught JS pageerrors', report.pageErrors.length === 0 ? 'PASSED' : 'FAILED', `count=${report.pageErrors.length}`);
  addCheck('FE-09', 'Console errors captured', report.consoleErrors.length === 0 ? 'PASSED' : 'POTENTIAL ISSUE', `count=${report.consoleErrors.length}`);

  await browser.close();
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
  log(`Saved report JSON to ${OUT_JSON}`);
} finally {
  previewProc.kill();
  apiServer.close();
  log('Cleaned up local Vite preview and Express API servers.');
}
