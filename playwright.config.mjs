// End-to-end tests: npm test. Uses a local copy of the PeerJS broker so the live-room test needs no internet.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: 'http://localhost:4173', browserName: 'chromium', acceptDownloads: true },
  webServer: [
    { command: 'node tests/server.mjs 4173', url: 'http://localhost:4173/index.html', reuseExistingServer: !process.env.CI },
    { command: 'npx peerjs --host 127.0.0.1 --port 9000 --path /cid', port: 9000, reuseExistingServer: !process.env.CI },
  ],
});
