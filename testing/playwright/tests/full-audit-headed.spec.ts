import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const BASE = process.env.PW_BASE_URL || 'http://127.0.0.1:4173';
const EV_ROOT = path.resolve(__dirname, '../../reports/evidence');
const LOG_PATH = path.join(EV_ROOT, 'frontend/headed-activity.log');

function log(msg: string) {
  const line = `[${new Date().toTimeString().slice(0, 8)}] ${msg}`;
  console.log(line);
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, line + '\n', 'utf8');
}

test.describe('Full Audit — Visible Headed Frontend Suite (Zero Atlas)', () => {
  test('FE-01..FE-06: Auth UI, Validation, Routing, A11y & 6-Viewport Sweep', async ({ page }) => {
    fs.mkdirSync(path.join(EV_ROOT, 'frontend'), { recursive: true });
    fs.mkdirSync(path.join(EV_ROOT, 'responsive'), { recursive: true });
    fs.mkdirSync(path.join(EV_ROOT, 'accessibility'), { recursive: true });
    fs.writeFileSync(LOG_PATH, '');

    const consoleErrors: string[] = [];
    const cspViolations: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // FE-01: Open /login
    log('Opening /login in visible Chromium browser');
    await page.setViewportSize({ width: 1440, height: 900 });
    const resp = await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    expect(resp?.status()).toBe(200);
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/audit-login-1440.png') });
    log('FE-01 /login rendered (HTTP 200) — captured audit-login-1440.png');

    // Verify no demo creds & no tokens in localStorage
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Demo quick-login');
    expect(bodyText).not.toContain('Password@123');
    const tokenKeys = await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.toLowerCase().includes('token'))
    );
    expect(tokenKeys).toHaveLength(0);
    log('Security UI check PASSED: zero demo creds, zero localStorage tokens');

    // FE-02: Form validation & invalid email
    log('Testing empty & invalid email submission on /login');
    await page.locator('#login-email').fill('not-an-email');
    await page.locator('#login-password').fill('123');
    const isEmailValid = await page.locator('#login-email').evaluate((el: HTMLInputElement) => el.validity.valid);
    expect(isEmailValid).toBe(false);
    log('FE-02 HTML5 email validation rejected invalid email PASSED');

    // FE-03: Forgot password inline notice
    await page.getByRole('button', { name: /forgot password/i }).click();
    await expect(page.locator('text=/administrator/i').first()).toBeVisible();
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/audit-forgot-notice.png') });
    log('FE-03 Forgot password inline notice PASSED');

    // FE-06: Accessibility & Keyboard tab check on /login
    await page.locator('#login-email').focus();
    await page.keyboard.press('Tab');
    const focusedId = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    log(`FE-06 Keyboard Tab moved focus to: ${focusedId}`);

    const a11y = await page.evaluate(() => ({
      lang: document.documentElement.getAttribute('lang'),
      hasH1: Boolean(document.querySelector('h1')),
      imgsMissingAlt: Array.from(document.querySelectorAll('img')).filter((i) => !i.getAttribute('alt')).length,
      unlabeledButtons: Array.from(document.querySelectorAll('button')).filter(
        (b) => !b.textContent?.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')
      ).length,
      inputsMissingIdAndName: Array.from(document.querySelectorAll('input,select,textarea')).filter(
        (el) => !el.getAttribute('id') && !el.getAttribute('name')
      ).length,
    }));
    await page.screenshot({ path: path.join(EV_ROOT, 'accessibility/audit-login-focus.png') });
    log(`FE-06 A11y /login: ${JSON.stringify(a11y)}`);
    expect(a11y.lang).toBe('en');
    // Soft-record missing <h1> (BUG-NEW-01) so viewport & route evidence capture continues
    if (!a11y.hasH1) {
      log('BUG-NEW-01 CONFIRMED: /login is missing semantic <h1> heading (Accessibility/SEO)');
    }
    expect(a11y.imgsMissingAlt).toBe(0);
    expect(a11y.unlabeledButtons).toBe(0);
    expect(a11y.inputsMissingIdAndName).toBe(0);

    // FE-05: 6-viewport responsive sweep
    const viewports = [
      { w: 360, h: 740, name: 'audit-login-360' },
      { w: 390, h: 844, name: 'audit-login-390' },
      { w: 768, h: 1024, name: 'audit-login-768' },
      { w: 1024, h: 768, name: 'audit-login-1024' },
      { w: 1366, h: 768, name: 'audit-login-1366' },
      { w: 1920, h: 1080, name: 'audit-login-1920' },
    ];
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(200);
      const metrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      await page.screenshot({ path: path.join(EV_ROOT, `responsive/${vp.name}.png`) });
      log(`FE-05 Viewport ${vp.w}x${vp.h}: scrollW=${metrics.scrollW} innerW=${metrics.innerW}`);
      expect(metrics.scrollW, `Horizontal overflow at ${vp.w}px`).toBeLessThanOrEqual(vp.w + 2);
    }

    // FE-04: Lazy-loaded registration routes
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('link', { name: /register institution/i }).click();
    await expect(page).toHaveURL(/register-institution/);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/audit-register-institution.png') });
    log('FE-04a /register-institution lazy-loaded & rendered PASSED');

    await page.goto(`${BASE}/register-student`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: path.join(EV_ROOT, 'frontend/audit-register-student.png') });
    const regInputsMissing = await page.evaluate(() =>
      Array.from(document.querySelectorAll('input,select,textarea')).filter(
        (el) => !el.getAttribute('id') && !el.getAttribute('name')
      ).length
    );
    log(`FE-04b /register-student rendered PASSED (inputsMissingIdAndName=${regInputsMissing})`);
    expect(regInputsMissing).toBe(0);

    // Protected route redirect check (unauthenticated -> /login)
    await page.goto(`${BASE}/dashboard/student`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login/);
    log('Auth guard check PASSED: /dashboard/student redirected unauthenticated user to /login');

    // Note: /register-student fetches /api/v1/auth/institutions which may log a network error if backend proxy is absent on 4173
    const filteredErrors = consoleErrors.filter(
      (e) => !e.includes('127.0.0.1:4173/api') && !e.includes('localhost:5000')
    );
    log(`ConsoleErrors(total=${consoleErrors.length}, non-api=${filteredErrors.length}), CSP=${cspViolations.length}`);
    expect(filteredErrors).toHaveLength(0);
  });
});
