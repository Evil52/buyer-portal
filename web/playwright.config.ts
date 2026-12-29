import { defineConfig } from '@playwright/test'

const demo = process.env.PLAYWRIGHT_DEMO === '1'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: demo ? 'https://eviltest.ru' : 'http://127.0.0.1:35837',
    browserName: 'chromium',
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: demo
    ? undefined
    : {
        command: '../bin/buyer-portal -addr 127.0.0.1:35837',
        url: 'http://127.0.0.1:35837/readyz',
      },
})
