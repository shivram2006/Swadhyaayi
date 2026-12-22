import { test, expect, Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const EV_ROOT = path.resolve(__dirname, '../../reports/evidence');
const LOG_FILE = path.resolve(__dirname, '../../reports/playwright-activity.log');
const TEST_PW = process.env.PW_TEST_PASSWORD || 'Password@123';

function log(msg: string) {
  const line = `[${new Date().toTimeString().slice(0, 8)}] ${msg}`;
  console.log(line);
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, line + '\n', 'utf-8');
}

function attachMonitors(page: Page) {
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/auth/login')) {
      failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });
  return { consoleErrors, failedRequests };
}

async function login(page: Page, email: string, label: string) {
  log(`Opening /login for ${label}`);
  await page.goto('/login');
  await page.locator('#login-email, input[type="email"]').first().fill(email);
  await page.locator('#login-password, input[type="password"]').first().fill(TEST_PW);
  log(`Submitting credentials for ${label} (password masked)`);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(dashboard|subscription)/, { timeout: 20_000 });
  log(`Landed on ${new URL(page.url()).pathname}`);
}

test.describe('Enterprise Audit — Visible Playwright Suite', () => {
  test('TC-01: Auth negative, forgot notice & register pages', async ({ page }) => {
    fs.writeFileSync(LOG_FILE, '');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/login-desktop.png') });
    log('Captured login-desktop.png');

    // Negative login
    await page.locator('#login-email').fill('bad-user@example.invalid');
    await page.locator('#login-password').fill('WrongPass123!');
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.locator('text=/invalid|failed|unauthorized/i').first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(EV_ROOT, 'security/login-wrong-password.png') });
    log('TC-01a Invalid login rejected cleanly PASSED');

    // Forgot password notice
    await page.getByRole('button', { name: /forgot password/i }).click();
    await expect(page.locator('text=/administrator/i').first()).toBeVisible();
    log('TC-01b Forgot password inline notice PASSED');

    // Institution registration link
    await page.getByRole('link', { name: /register institution/i }).click();
    await expect(page).toHaveURL(/register-institution/);
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/register-institution.png') });
    log('TC-01c Register institution route PASSED');
  });

  test('TC-02: Student multi-viewport responsiveness (360..1920px)', async ({ page }) => {
    const { consoleErrors, failedRequests } = attachMonitors(page);
    await login(page, 'student1@nit.ac.in', 'Student 1');
    await page.waitForLoadState('networkidle');

    const viewports = [
      { w: 360, h: 740, name: 'mobile-360' },
      { w: 390, h: 844, name: 'mobile-390' },
      { w: 768, h: 1024, name: 'tablet-768' },
      { w: 1024, h: 768, name: 'laptop-1024' },
      { w: 1366, h: 768, name: 'desktop-1366' },
      { w: 1920, h: 1080, name: 'desktop-1920' },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(250);
      const metrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        mainW: document.querySelector('main')?.getBoundingClientRect().width || 0,
      }));
      await page.screenshot({ path: path.join(EV_ROOT, `responsive/student-${vp.name}.png`) });
      log(`VP ${vp.name}: scrollW=${metrics.scrollW} innerW=${metrics.innerW} mainW=${metrics.mainW.toFixed(1)}`);
      expect(metrics.scrollW, `Horizontal overflow at ${vp.name}`).toBeLessThanOrEqual(vp.w + 2);
    }

    // Basic accessibility snapshot
    const a11y = await page.evaluate(() => {
      const imgsNoAlt = Array.from(document.querySelectorAll('img')).filter((i) => !i.getAttribute('alt')).length;
      const unlabeledButtons = Array.from(document.querySelectorAll('button')).filter(
        (b) => !b.textContent?.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')
      ).length;
      const inputsNoIdName = Array.from(document.querySelectorAll('input,select,textarea')).filter(
        (el) => !el.getAttribute('id') && !el.getAttribute('name') && !el.getAttribute('aria-label')
      ).length;
      const hasH1 = Boolean(document.querySelector('h1'));
      const lang = document.documentElement.getAttribute('lang');
      return { imgsNoAlt, unlabeledButtons, inputsNoIdName, hasH1, lang };
    });
    log(`A11y /dashboard/student: ${JSON.stringify(a11y)}`);

    // Core web vitals-like timing
    const perf = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0] as PerformanceEntry | undefined;
      return {
        ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadMs: nav ? Math.round(nav.loadEventEnd) : null,
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
      };
    });
    log(`Perf /dashboard/student: ${JSON.stringify(perf)}`);

    // Visit Coding Workspace & capture evidence
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/coding/easy-ps-100-decode-ways');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/coding-workspace.png') });
    log('Captured coding-workspace.png');

    // Visit Mock Interview setup
    await page.goto('/mock-interview');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/mock-interview-setup.png') });
    log('Captured mock-interview-setup.png');

    log(`TC-02 ConsoleErrors=${consoleErrors.length} FailedReqs=${failedRequests.length}`);
    expect(consoleErrors).toHaveLength(0);
    expect(failedRequests).toHaveLength(0);
  });

  test('TC-03a: Faculty portal smoke', async ({ page }) => {
    const { consoleErrors, failedRequests } = attachMonitors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, 'faculty@nit.ac.in', 'Faculty');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/faculty-dashboard.png') });
    await page.goto('/faculty/question-bank');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/faculty-question-bank.png') });
    await page.getByRole('button', { name: /log out/i }).click();
    await page.waitForURL(/\/login/);
    log(`TC-03a ConsoleErrors=${consoleErrors.length} FailedReqs=${failedRequests.length}`);
    expect(consoleErrors).toHaveLength(0);
    expect(failedRequests).toHaveLength(0);
  });

  test('TC-03b: Admin portal smoke', async ({ page }) => {
    const { consoleErrors, failedRequests } = attachMonitors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, 'admin@nit.ac.in', 'College Admin');
    await page.waitForLoadState('networkidle');
    await page.goto('/admin/students');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/admin-students.png') });
    await page.getByRole('button', { name: /log out/i }).click();
    await page.waitForURL(/\/login/);
    log(`TC-03b ConsoleErrors=${consoleErrors.length} FailedReqs=${failedRequests.length}`);
    expect(consoleErrors).toHaveLength(0);
    expect(failedRequests).toHaveLength(0);
  });

  test('TC-03c: Super Admin portal smoke', async ({ page }) => {
    const { consoleErrors, failedRequests } = attachMonitors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, 'super@swadhyayi.com', 'Super Admin');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/super-dashboard.png') });
    await page.goto('/super/subscriptions');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/super-subscriptions.png') });
    log(`TC-03c ConsoleErrors=${consoleErrors.length} FailedReqs=${failedRequests.length}`);
    expect(consoleErrors).toHaveLength(0);
    expect(failedRequests).toHaveLength(0);
  });
});
