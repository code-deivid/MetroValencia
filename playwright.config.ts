import { defineConfig, devices } from '@playwright/test'

// E2E runs against the production build (vite preview), on its own port so it never
// collides with a dev server. WebGL in headless Chromium uses SwiftShader.
const PORT = 4188

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // SwiftShader renders WebGL on the CPU: too many parallel maps starve each other.
  workers: process.env.CI ? 1 : 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testMatch: /mobile\.spec\.ts/,
    },
    {
      // WebKit, Safari's engine, with an iPhone's screen and touch. Not Safari on iOS itself: the
      // virtual keyboard, the dynamic toolbars and the back gesture still need a real device.
      name: 'iphone',
      use: { ...devices['iPhone 15'], launchOptions: {} },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: {
    command: `npm run build-only && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
