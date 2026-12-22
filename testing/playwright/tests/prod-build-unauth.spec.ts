import { test, expect } from '@playwright/test';

const PREVIEW_URL = process.env.PW_BASE_URL || 'http://127.0.0.1:4173';

test.describe('Production Build Verification (Unauthenticated, Zero Atlas Traffic)', () => {
  test('Login page loads cleanly with CSP header, self-hosted fonts, zero demo creds, zero overflow', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const resp = await page.goto(`${PREVIEW_URL}/login`, { waitUntil: 'networkidle' });
    expect(resp).not.toBeNull();
    expect(resp!.status()).toBe(200);

    // Security headers on production preview
    const headers = resp!.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).not.toContain('fonts.googleapis.com');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(headers['x-content-type-options']).toBe('nosniff');

    // No demo credentials rendered in production build
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Demo quick-login');
    expect(bodyText).not.toContain('Password@123');
    expect(bodyText).not.toContain('student1@nit.ac.in');

    // Zero form controls missing both id and name
    const missingIdName = await page.evaluate(() =>
      Array.from(document.querySelectorAll('input,select,textarea')).filter(
        (el) => !el.getAttribute('id') && !el.getAttribute('name')
      ).length
    );
    expect(missingIdName).toBe(0);

    // No tokens stored in localStorage
    const lsKeys = await page.evaluate(() => Object.keys(localStorage));
    expect(lsKeys.filter((k) => k.toLowerCase().includes('token'))).toHaveLength(0);

    // External Google Fonts must NOT be requested
    const html = await page.content();
    expect(html).not.toContain('fonts.googleapis.com');

    // Responsive check at 360px and 1440px
    for (const w of [360, 1440]) {
      await page.setViewportSize({ width: w, height: 800 });
      const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollW).toBeLessThanOrEqual(w + 2);
    }

    // Measure initial JS loaded on /login
    const jsBytes = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      return resources
        .filter((r) => r.name.endsWith('.js'))
        .reduce((sum, r) => sum + (r.decodedBodySize || r.transferSize || 0), 0);
    });
    console.log(`LOGIN_JS_DECODED_BYTES=${jsBytes}`);

    // Register institution route lazy-loads cleanly
    await page.getByRole('link', { name: /register institution/i }).click();
    await expect(page).toHaveURL(/register-institution/);

    // Verify no CSP violations or console errors
    expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toHaveLength(0);
  });
});
