import { defineConfig } from "@playwright/test";

const PORT = 3130;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: `http://localhost:${PORT}`, actionTimeout: 10_000, trace: "retain-on-failure" },
  webServer: {
    command: `npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { DEMO_START_LIMIT: "100000", ENQUIRY_LIMIT: "100000", SCAN_LIMIT: "100000", RECEPTIONIST_KEY: "test-receptionist-key-000000000000", CRON_KEY: "test-cron-key-00000000000000000000" },
  },
});
