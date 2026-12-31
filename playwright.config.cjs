const { defineConfig } = require("@playwright/test");
const { existsSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const local = "http://127.0.0.1:3197";
const baseURL = process.env.BROWSER_URL || local;
const chrome =
  process.platform === "win32" &&
  existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe");
module.exports = defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 120000,
  expect: { timeout: 9500 },
  use: {
    actionTimeout: 12000,
    baseURL,
    viewport: { width: 1366, height: 900 },
    channel: chrome ? "chrome" : undefined,
  },
  webServer: process.env.BROWSER_URL
    ? undefined
    : {
        command: "node dist/main.js",
        url: local + "/health",
        env: {
          PORT: "3197",
          DB_FILE: join(tmpdir(), "nereid-" + Date.now() + ".sqlite"),
          SCENARIO: "mission",
          DATABASE_URL: "",
          REDIS_URL: "",
        },
      },
});
