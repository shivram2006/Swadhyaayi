import { defineConfig, devices } from '@playwright/test';
import path from 'path';

const BASE_URL = process.env.PW_BASE_URL || 'http://localhost:3000';
const HEADLESS = process.env.PW_HEADLESS === 'true';

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  outputDir: path.resolve(__dirname, '../recordings'),
  reporter: [
    ['list'],
    ['html', { outputFolder: path.resolve(__dirname, '../reports/playwright'), open: 'never' }],
  ],
  use: {
    baseURL: BASE_URL,
    headless: HEADLESS, // Defaults to visible headed browser window
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    video: 'on',
    trace: 'retain-on-failure',
    launchOptions: {
      slowMo: Number(process.env.PW_SLOW_MO || 150),
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'msedge',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
    },
  ],
});
