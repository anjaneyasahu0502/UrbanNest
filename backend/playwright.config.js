const { defineConfig, devices } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const port = process.env.PORT || 8080;
const baseURL = process.env.BASE_URL || `http://localhost:${port}`;
const mailpitApiUrl = (process.env.MAILPIT_API_URL || 'http://127.0.0.1:8025').replace(/\/+$/, '');
const mailpitExecutable = path.resolve(__dirname, '..', 'mailpit-windows-amd64', 'mailpit.exe');
const webServers = [];

if (process.platform === 'win32' && fs.existsSync(mailpitExecutable)) {
  webServers.push({
    command: `"${mailpitExecutable}" --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --disable-version-check`,
    url: `${mailpitApiUrl}/api/v1/info`,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  });
}

webServers.push({
  command: 'npm start',
  url: baseURL,
  reuseExistingServer: false,
  timeout: 120 * 1000,
  env: {
    OPEN_BROWSER: 'false',
    NODE_ENV: 'test',
    EMAIL_HOST: '127.0.0.1',
    EMAIL_PORT: '1025',
    SENDGRID_API_KEY: '',
    SENDGRID_FROM_EMAIL: '',
    SENDGRID_FROM_NAME: '',
  },
});

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],

  webServer: webServers,
});
