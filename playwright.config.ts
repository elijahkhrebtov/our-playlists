import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3202";
export default defineConfig({
  testDir: "tests",
  use: { baseURL, launchOptions: { executablePath: process.env.CHROME } },
  webServer: process.env.EXTERNAL_SERVER
    ? undefined
    : {
        command: "npm run start -- -p 3202",
        env: {
          APP_URL: baseURL,
          TG_CLIENT_ID: "123",
          TG_CLIENT_SECRET: "fixture",
        },
        wait: { stdout: /Ready in/ },
      },
});
