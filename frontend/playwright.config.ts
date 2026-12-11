import { defineConfig } from "@playwright/test";

const localServer = process.env.RADAR_ACCESSIBILITY_URL;

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: localServer || "http://localhost:3001",
    viewport: { width: 1440, height: 1000 },
  },
  webServer: localServer ? undefined : {
    command: "npm run dev -- --port 3001",
    url: "http://localhost:3001",
    reuseExistingServer: true,
  },
  reporter: "list",
});
