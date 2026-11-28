// src/pages/OrdersPage.test.jsx
import React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import { server } from "../test/server";
import OrdersPage from "./OrdersPage";
import IncomingOrdersPage from "./IncomingOrdersPage";
import { renderWithProviders } from "../test/utils";

const order = {
  id: 42,
  status: "new",
  total: 7000,
  address: "Астана, ул. Женис, 62",
  created_at: "2026-11-28T10:00:00.000Z",
  items: [{ productId: 1, name: "Мёд гречишный", quantity: 2, price: 3500 }],
};

describe("OrdersPage — «Мои заказы»", () => {
  test("пока грузим — индикатор, потом список заказов", async () => {
    server.use(
      http.get("*/api/shop-orders/my", async () => {
        await delay(100);
        return HttpResponse.json([order]);
      }),
    );
    renderWithProviders(<OrdersPage />);
    expect(screen.getByText(/загрузка заказов/i)).toBeInTheDocument();
    expect(await screen.findByText("Заказ №42")).toBeInTheDocument(); // строка точная: у кнопки «Отменить заказ №42» текст другой
    expect(screen.getByText(/Мёд гречишный — 2 ×/)).toBeInTheDocument();
  });

  test("нет заказов — понятное сообщение", async () => {
    server.use(http.get("*/api/shop-orders/my", () => HttpResponse.json([])));
    renderWithProviders(<OrdersPage />);
    expect(await screen.findByText(/пока нет заказов/i)).toBeInTheDocument();
  });

  test("сервер упал — сообщение об ошибке", async () => {
    server.use(
      http.get("*/api/shop-orders/my", () =>
        HttpResponse.json({ error: "Внутренняя ошибка сервера" }, { status: 500 }),
      ),
    );
    renderWithProviders(<OrdersPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/внутренняя ошибка/i);
  });

  test("createdId показывает «Заказ №42 оформлен»", async () => {
    server.use(http.get("*/api/shop-orders/my", () => HttpResponse.json([order])));
    renderWithProviders(<OrdersPage createdId={42} />);
    expect(await screen.findByRole("status")).toHaveTextContent("Заказ №42 оформлен");
  });

  test("«Отменить» отправляет POST и меняет статус; у отменённого кнопки нет", async () => {
    let cancelled = false;
    server.use(
      http.get("*/api/shop-orders/my", () => HttpResponse.json([order])),
      http.post("*/api/shop-orders/42/cancel", () => {
        cancelled = true;
        return HttpResponse.json({ id: 42, status: "cancelled" });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<OrdersPage />);
    await user.click(await screen.findByRole("button", { name: /отменить заказ №42/i }));
    expect(await screen.findByText(/Отменён/)).toBeInTheDocument();
    expect(cancelled).toBe(true);
    expect(screen.queryByRole("button", { name: /отменить заказ/i })).not.toBeInTheDocument();
  });

  test("отмена не удалась (409) — ошибка видна, статус прежний", async () => {
    server.use(
      http.get("*/api/shop-orders/my", () => HttpResponse.json([order])),
      http.post("*/api/shop-orders/42/cancel", () =>
        HttpResponse.json({ error: "Заказ уже нельзя отменить" }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<OrdersPage />);
    await user.click(await screen.findByRole("button", { name: /отменить заказ №42/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Заказ уже нельзя отменить");
    expect(screen.getByText(/Новый/)).toBeInTheDocument();
  });
});

describe("IncomingOrdersPage — «Заказы на мои товары»", () => {
  test("показывает покупателя, товар и количество", async () => {
    server.use(
      http.get("*/api/shop-orders/incoming", () =>
        HttpResponse.json([
          {
            orderId: 42,
            status: "new",
            created_at: "2026-11-28T10:00:00.000Z",
            address: "Астана, ул. Женис, 62",
            buyerName: "Айгерим",
            product: "Мёд гречишный",
            quantity: 2,
            price: 3500,
          },
        ]),
      ),
    );
    renderWithProviders(<IncomingOrdersPage />);
    const row = (await screen.findByText("Айгерим")).closest("tr");
    expect(within(row).getByText("Мёд гречишный")).toBeInTheDocument();
    expect(within(row).getByText("2")).toBeInTheDocument();
  });

  test("403 — сообщение об ошибке", async () => {
    server.use(
      http.get("*/api/shop-orders/incoming", () =>
        HttpResponse.json({ error: "Недостаточно прав" }, { status: 403 }),
      ),
    );
    renderWithProviders(<IncomingOrdersPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Недостаточно прав");
  });
});
