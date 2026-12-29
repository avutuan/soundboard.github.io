import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
    testDir: 'tests',
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    use: { baseURL: 'http://localhost:4173', viewport: { width: 1366, height: 650 } },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 650 } } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1366, height: 650 } } },
        { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1366, height: 650 } } },
    ],
    webServer: {
        command: 'python3 -m http.server 4173',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        stderr: 'ignore',
    },
})
