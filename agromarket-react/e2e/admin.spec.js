import { test, expect } from "@playwright/test";

// В проекте нет роли «фермер»: товары добавляет admin (создаётся при db:init).
// Данные берём из переменных окружения (.env.e2e), не из кода.
const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;
const API_URL = process.env.E2E_API_URL || "http://localhost:3000/api";

test.skip(!email || !password, "Задайте E2E_ADMIN_EMAIL и E2E_ADMIN_PASSWORD (.env.e2e)");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  const panel = page.getByRole("region", { name: "Вход" });
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("Пароль").fill(password);
  await panel.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
});

test("админ добавляет товар, и он появляется в каталоге", async ({ page, request }) => {
  const name = `Тестовый мёд ${Date.now()}`;
  const form = page.getByRole("region", { name: "Добавить товар" });
  await form.getByLabel("Название").fill(name);
  await form.getByLabel(/цена/i).fill("1234");
  await form.getByLabel("Категория").fill("Тест");

  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith("/products") && r.request().method() === "POST",
    ),
    form.getByRole("button", { name: "Добавить" }).click(),
  ]);
  expect(response.status()).toBe(201);
  const created = await response.json();

  try {
    await expect(
      page.getByTestId("product-card").filter({ hasText: name }),
    ).toBeVisible();
  } finally {
    // В интерфейсе нет кнопки «Удалить», поэтому убираем за собой через API
    const token = await page.evaluate(() => localStorage.getItem("token"));
    await request.delete(`${API_URL}/products/${created.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
});

test("цена -500: браузер не даёт отправить форму (min=0)", async ({ page }) => {
  let posts = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/products") && r.method() === "POST") posts += 1;
  });

  const form = page.getByRole("region", { name: "Добавить товар" });
  await form.getByLabel("Название").fill("Не должен появиться");
  await form.getByLabel(/цена/i).fill("-500");
  await form.getByRole("button", { name: "Добавить" }).click();

  const underflow = await form
    .getByLabel(/цена/i)
    .evaluate((el) => el.validity.rangeUnderflow);
  expect(underflow).toBe(true);
  expect(posts).toBe(0); // запрос до сервера вообще не ушёл
});

test("цена -500 в обход браузера: сервер отвечает 400, ошибка видна", async ({ page }) => {
  const form = page.getByRole("region", { name: "Добавить товар" });
  // имитируем «умного» пользователя: убираем браузерную проверку min
  await form.getByLabel(/цена/i).evaluate((el) => el.removeAttribute("min"));
  await form.getByLabel("Название").fill("Не должен появиться");
  await form.getByLabel(/цена/i).fill("-500");
  await form.getByRole("button", { name: "Добавить" }).click();

  await expect(form.getByRole("alert")).toContainText("Поле price должно быть целым числом ≥ 0");
});
