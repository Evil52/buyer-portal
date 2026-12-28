import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:18080',
    browserName: 'chromium',
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: '../bin/buyer-portal -addr 127.0.0.1:18080',
    url: 'http://127.0.0.1:18080/readyz',
  },
})
