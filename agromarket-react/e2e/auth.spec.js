import { test, expect } from "@playwright/test";

test("новый покупатель регистрируется, видит своё имя и может выйти", async ({ page }) => {
  const email = `e2e${Date.now()}@test.kz`; // уникальный, тест можно повторять

  await page.goto("/");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();

  const panel = page.getByRole("region", { name: "Регистрация" });
  await panel.getByLabel("Имя", { exact: true }).fill("E2E Тестов");
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("Пароль").fill("12345678");
  await panel.getByRole("button", { name: "Зарегистрироваться" }).click();

  // регистрация выдаёт роль user (не admin) — это правильно
  await expect(page.getByText("Вы вошли как E2E Тестов (user)")).toBeVisible();
  // обычному пользователю форма добавления товара не показывается
  await expect(page.getByRole("region", { name: "Добавить товар" })).toHaveCount(0);

  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page.getByRole("region", { name: "Вход" })).toBeVisible();
});

test("неверный пароль — ошибка, форма входа остаётся на месте", async ({ page }) => {
  await page.goto("/");
  const panel = page.getByRole("region", { name: "Вход" });
  await panel.getByLabel("Email").fill("nobody@test.kz");
  await panel.getByLabel("Пароль").fill("wrong-password");
  await panel.getByRole("button", { name: "Войти" }).click();

  await expect(panel.getByRole("alert")).toContainText(/неверный/i);
  await expect(panel).toBeVisible();
  await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
});
