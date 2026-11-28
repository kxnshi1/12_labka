import { test, expect } from "@playwright/test";

// Сценарий покупателя целиком. Запускать ТОЛЬКО на локальном API с базой для разработки:
// тест создаёт пользователя и заказ и списывает остаток. На продакшене — только @smoke.
test("покупатель кладёт товар в корзину и оформляет заказ", async ({ page }) => {
  test.setTimeout(90_000);
  const email = `buyer${Date.now()}@test.kz`;
  await page.goto("/");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  const panel = page.getByRole("region", { name: "Регистрация" });
  await panel.getByLabel("Имя", { exact: true }).fill("E2E Покупатель");
  await panel.getByLabel("Email").fill(email);
  await panel.getByLabel("Пароль").fill("12345678");
  await panel.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page.getByText("Вы вошли как E2E Покупатель (user)")).toBeVisible();

  // первая карточка, товар которой есть в наличии
  const card = page
    .getByTestId("product-card")
    .filter({ has: page.getByRole("button", { name: "В корзину", disabled: false }) })
    .first();
  await expect(card).toBeVisible({ timeout: 70_000 });
  const name = (await card.getByRole("heading").innerText()).trim();
  await card.getByRole("button", { name: "В корзину" }).click();

  await page.getByRole("button", { name: "Товаров в корзине: 1" }).click();
  await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  await page.getByLabel(/адрес доставки/i).fill("Астана, ул. Женис, 62");
  await page.getByRole("button", { name: /оформить заказ/i }).click();

  await expect(page.getByRole("status").filter({ hasText: /заказ №\d+ оформлен/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Мои заказы" })).toBeVisible();
  await expect(page.getByText(name).first()).toBeVisible(); // заказ есть в «Моих заказах»
});
