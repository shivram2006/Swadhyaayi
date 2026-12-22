import { test, expect, Page } from '@playwright/test';
import path from 'path';

const SCREENSHOT_DIR = path.resolve(__dirname, '../../screenshots');

// Dedicated test credentials via env vars (never hardcode real secrets)
const TEST_EMAIL = process.env.PW_TEST_EMAIL || 'student1@nit.ac.in';
const TEST_PASSWORD = process.env.PW_TEST_PASSWORD || 'Password@123';

function logStep(msg: string) {
  const ts = new Date().toTimeString().slice(0, 8);
  console.log(`[${ts}] ${msg}`);
}

function attachMonitors(page: Page) {
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/auth/login')) {
      failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return { consoleErrors, failedRequests };
}

export async function loginAsStudent(page: Page, email = TEST_EMAIL, password = TEST_PASSWORD) {
  logStep('Opening /login');
  await page.goto('/login');
  logStep('Entering test email');
  await page.locator('#login-email, input[type="email"]').first().fill(email);
  logStep('Entering test password (masked)');
  await page.locator('#login-password, input[type="password"]').first().fill(password);
  logStep('Clicking Sign In');
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/(dashboard|subscription)/, { timeout: 15_000 });
  logStep(`Authenticated — landed on ${new URL(page.url()).pathname}`);
}

test.describe('Swadhyayi E2E Smoke & Auth Flows', () => {
  test('Rejects invalid credentials gracefully on /login', async ({ page }) => {
    logStep('Opening /login for negative auth test');
    await page.goto('/login');
    await page.locator('#login-email, input[type="email"]').first().fill('invalid-test@example.invalid');
    await page.locator('#login-password, input[type="password"]').first().fill('WrongPass#123');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page.locator('text=/invalid|failed|unauthorized/i').first()).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'login-invalid.png') });
    logStep('Negative auth test PASSED');
  });

  test('Student login, core navigation & zero runtime crashes', async ({ page }) => {
    const { consoleErrors, failedRequests } = attachMonitors(page);
    await loginAsStudent(page);

    const routes = [
      '/dashboard/student',
      '/coding',
      '/aptitude',
      '/roadmaps',
      '/leaderboard',
      '/tests',
      '/resume',
      '/jobs',
      '/applications',
      '/mock-interview',
    ];

    for (const route of routes) {
      logStep(`Navigating to ${route}`);
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('main')).toBeVisible();
    }

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'student-final.png'), fullPage: false });
    logStep(`Console errors: ${consoleErrors.length}, Failed network calls: ${failedRequests.length}`);
    expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join('\n')}`).toHaveLength(0);
    expect(failedRequests, `Unexpected failed requests: ${failedRequests.join('\n')}`).toHaveLength(0);
    logStep('Student navigation smoke test PASSED');
  });
});
