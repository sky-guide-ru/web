import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.resolve(process.env.API_DIR || path.join(root, '..', 'api'));
const baseURL = process.env.E2E_URL || `http://127.0.0.1:${process.env.BROWSER_PORT || 4090}`;
export default defineConfig({
  testDir: '.', testMatch: '*.spec.mjs', workers: 1, timeout: 90_000,
  outputDir: path.join(root, 'results'), reporter: [['list'], ['html', { outputFolder: path.join(root, 'browser-report'), open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: process.env.E2E_URL ? undefined : {
    command: `${JSON.stringify(process.execPath)} src/index.js`, cwd: api,
    url: `${baseURL}/healthz`, timeout: 120_000,
    env: { PORT: new URL(baseURL).port, WEB_DIST: path.join(root, 'dist'), HYPIXEL_API_KEY: '', PRICE_BACKFILL: '0' },
  },
});
