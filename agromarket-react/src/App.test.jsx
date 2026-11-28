import React from "react";
import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import App from "./App";
import { server } from "./test/server";
import { renderWithProviders } from "./test/utils";

// На странице две формы с полем Email (вход и оптовая заявка), поэтому
// форму входа ищем как «регион» по её заголовку, а не по всей странице
const loginPanel = () => within(screen.getByRole("region", { name: "Вход" }));

describe("App — каталог", () => {
  test("показывает товары из API", async () => {
    renderWithProviders(<App />);
    expect(await screen.findByText("Мёд алтайский")).toBeInTheDocument();
    expect(screen.getByText("Картофель молодой")).toBeInTheDocument();
    expect(screen.getAllByTestId("product-card")).toHaveLength(2);
  });

  test("пока данные грузятся — индикатор загрузки", async () => {
    server.use(
      http.get("*/api/products", async () => {
        await delay(200);
        return HttpResponse.json([]);
      }),
    );
    renderWithProviders(<App />);
    expect(screen.getByText(/загрузка товаров/i)).toBeInTheDocument();
    // дожидаемся конца запроса, чтобы тест не оставил «висящий» fetch
    expect(await screen.findByText(/ничего не найдено/i)).toBeInTheDocument();
    expect(screen.queryByText(/загрузка товаров/i)).not.toBeInTheDocument();
  });

  test("пустой каталог — понятное сообщение", async () => {
    server.use(http.get("*/api/products", () => HttpResponse.json([])));
    renderWithProviders(<App />);
    expect(await screen.findByText(/ничего не найдено/i)).toBeInTheDocument();
  });

  test("сервер упал (500) — сообщение об ошибке, а не «ничего не найдено»", async () => {
    server.use(
      http.get("*/api/products", () =>
        HttpResponse.json({ error: "Internal" }, { status: 500 }),
      ),
    );
    renderWithProviders(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /не удалось загрузить/i,
    );
    expect(screen.queryByText(/ничего не найдено/i)).not.toBeInTheDocument();
  });

  test("поиск отправляет ?search= и показывает только найденное", async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await screen.findByText("Картофель молодой");

    await user.click(screen.getByLabelText(/поиск товаров/i));
    await user.paste("мёд"); // одно событие input — один запрос

    await waitFor(() =>
      expect(screen.queryByText("Картофель молодой")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Мёд алтайский")).toBeInTheDocument();
  });

  test("«В корзину» увеличивает счётчик в шапке", async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await screen.findByText("Мёд алтайский");
    expect(screen.getByLabelText("Товаров в корзине: 0")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /в корзину/i })[0]);
    expect(screen.getByLabelText("Товаров в корзине: 1")).toBeInTheDocument();
  });
});

describe("App — вход и выход", () => {
  test("без токена показывается форма входа", async () => {
    renderWithProviders(<App />);
    expect(await screen.findByRole("region", { name: "Вход" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Выйти" })).not.toBeInTheDocument();
  });

  test("успешный вход сохраняет токен и показывает имя и роль", async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await screen.findByRole("region", { name: "Вход" });

    await user.type(loginPanel().getByLabelText(/email/i), "admin@agro.kz");
    await user.type(loginPanel().getByLabelText(/пароль/i), "secret123");
    await user.click(loginPanel().getByRole("button", { name: /войти/i }));

    expect(await screen.findByText(/вы вошли как айгерим \(admin\)/i)).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBe("test-token");
    expect(JSON.parse(localStorage.getItem("user"))).toMatchObject({ role: "admin" });
  });

  test("неверный пароль: ошибка, токен не сохраняется", async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />);
    await screen.findByRole("region", { name: "Вход" });

    await user.type(loginPanel().getByLabelText(/email/i), "admin@agro.kz");
    await user.type(loginPanel().getByLabelText(/пароль/i), "wrong");
    await user.click(loginPanel().getByRole("button", { name: /войти/i }));

    expect(await screen.findByText("Неверный email или пароль")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });

  test("сохранённый токен проверяется через /auth/me, «Выйти» очищает сессию", async () => {
    localStorage.setItem("token", "test-token");
    const user = userEvent.setup();
    renderWithProviders(<App />);

    expect(await screen.findByText(/вы вошли как айгерим/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Выйти" }));

    expect(await screen.findByRole("region", { name: "Вход" })).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });

  test("просроченный токен (401 от /auth/me) — возврат к форме входа", async () => {
    localStorage.setItem("token", "expired-token");
    renderWithProviders(<App />);

    expect(await screen.findByRole("region", { name: "Вход" })).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });
});

describe("App — права доступа в интерфейсе", () => {
  test("админ видит форму «Добавить товар»", async () => {
    localStorage.setItem("token", "test-token");
    renderWithProviders(<App />);
    expect(
      await screen.findByRole("region", { name: "Добавить товар" }),
    ).toBeInTheDocument();
  });

  test("обычный пользователь формы «Добавить товар» не видит", async () => {
    localStorage.setItem("token", "test-token");
    server.use(
      http.get("*/api/auth/me", () =>
        HttpResponse.json({ id: 8, name: "Покупатель", email: "u@agro.kz", role: "user" }),
      ),
    );
    renderWithProviders(<App />);

    expect(await screen.findByText(/вы вошли как покупатель \(user\)/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Добавить товар" }),
    ).not.toBeInTheDocument();
  });
});
