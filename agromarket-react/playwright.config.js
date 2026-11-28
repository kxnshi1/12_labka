import { defineConfig, devices } from "@playwright/test";

// Данные админа для E2E лежат в .env.e2e (файл в .gitignore). Playwright сам
// .env не читает, поэтому подгружаем вручную; уже заданные переменные не трогаем
try {
  process.loadEnvFile(".env.e2e");
} catch {
  /* файла нет — переменные могут быть заданы в оболочке или CI */
}

const baseURL = process.env.BASE_URL || "http://localhost:5173";
const isRemote = Boolean(process.env.BASE_URL);

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry", // запись шагов при повторе
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // локально Playwright сам поднимет Vite; для продакшена (BASE_URL) — нет
  webServer: isRemote
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:5173",
        reuseExistingServer: true,
      },
});
