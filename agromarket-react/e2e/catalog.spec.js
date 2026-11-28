import { test, expect } from "@playwright/test";

// Только чтение: эти тесты безопасно запускать и на продакшене.
// Бесплатный Render «спит» и просыпается до ~50 с — даём запас по времени.
test.describe("каталог", () => {
  test.setTimeout(90_000);

  test("@smoke главная открывается, каталог показывает товары", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/АгроМаркет/);
    await expect(page.getByRole("heading", { name: "Каталог" })).toBeVisible();
    await expect(page.getByTestId("product-card").first()).toBeVisible({
      timeout: 70_000,
    });
  });

  test("@smoke поиск находит товар по названию", async ({ page }) => {
    await page.goto("/");
    const first = page.getByTestId("product-card").first();
    await expect(first).toBeVisible({ timeout: 70_000 });
    // название берём из самого каталога, чтобы тест не зависел от данных
    const name = (await first.getByRole("heading").innerText()).trim();

    await page.getByLabel("Поиск товаров").fill(name);

    await expect(
      page.getByTestId("product-card").filter({ hasText: name }).first(),
    ).toBeVisible();
  });

  test("поиск без совпадений показывает «Ничего не найдено»", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("product-card").first()).toBeVisible({
      timeout: 70_000,
    });
    await page.getByLabel("Поиск товаров").fill("zzz-такого-товара-нет");
    await expect(page.getByText(/ничего не найдено/i)).toBeVisible();
  });

  test("«В корзину» увеличивает счётчик", async ({ page }) => {
    await page.goto("/");
    await page
      .getByTestId("product-card")
      .first()
      .getByRole("button", { name: /в корзину/i })
      .click({ timeout: 70_000 });
    await expect(page.getByLabel("Товаров в корзине: 1")).toBeVisible();
  });

  test("@smoke корзина открывается", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /товаров в корзине/i }).click();
    await expect(page.getByRole("heading", { name: "Корзина" })).toBeVisible();
  });
});
