import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', timeout: 40_000, workers: 2, reporter: [['list']], outputDir: '../../test-results',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'Asia/Manila', serviceWorkers: 'block', launchOptions: { executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: true },
});
