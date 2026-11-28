// src/pages/CartPage.test.jsx
import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import { server } from "../test/server";
import CartPage from "./CartPage";
import { renderWithProviders } from "../test/utils";

const cart = [
  { productId: 1, name: "Мёд гречишный", price: 3500, quantity: 2 },
  { productId: 2, name: "Картофель молодой", price: 250, quantity: 4 },
];
const buyer = { id: 8, name: "Айгерим", role: "user" };

function renderCart({ loggedIn = true, withItems = true } = {}) {
  if (withItems) localStorage.setItem("cart", JSON.stringify(cart));
  if (loggedIn) localStorage.setItem("token", "test-token");
  const onNavigate = vi.fn();
  const onCreated = vi.fn();
  renderWithProviders(
    <CartPage user={loggedIn ? buyer : null} onNavigate={onNavigate} onCreated={onCreated} />,
  );
  return { onNavigate, onCreated };
}

async function checkout(user) {
  await user.type(screen.getByLabelText(/адрес доставки/i), "Астана, ул. Женис, 62");
  await user.click(screen.getByRole("button", { name: /оформить заказ/i }));
}

describe("CartPage", () => {
  test("пустая корзина — сообщение и переход в каталог", async () => {
    const user = userEvent.setup();
    const { onNavigate } = renderCart({ withItems: false });
    expect(screen.getByText(/корзина пуста/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /в каталог/i }));
    expect(onNavigate).toHaveBeenCalledWith("catalog");
  });

  test("показывает позиции и итог", () => {
    renderCart();
    expect(screen.getByText("Мёд гречишный")).toBeInTheDocument();
    expect(screen.getByTestId("cart-total")).toHaveTextContent(/8\s?000/); // 2×3500 + 4×250
  });

  test("«+» и «−» меняют количество и пересчитывают итог", async () => {
    const user = userEvent.setup();
    renderCart();
    await user.click(screen.getByRole("button", { name: "Больше: Картофель молодой" }));
    expect(screen.getByTestId("cart-total")).toHaveTextContent(/8\s?250/);
    await user.click(screen.getByRole("button", { name: "Меньше: Мёд гречишный" }));
    expect(screen.getByTestId("cart-total")).toHaveTextContent(/4\s?750/);
    expect(screen.getByRole("button", { name: "Меньше: Мёд гречишный" })).toBeDisabled(); // меньше 1 нельзя
  });

  test("успешный заказ: в запросе нет цен, корзина очищается, вызван onCreated", async () => {
    let sent;
    server.use(
      http.post("*/api/shop-orders", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ id: 42, status: "new", total: 8000 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const { onCreated } = renderCart();
    await checkout(user);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(42));
    expect(sent.items).toEqual([
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 4 },
    ]);
    expect(sent.address).toBe("Астана, ул. Женис, 62");
    // корзина пишется в localStorage в эффекте — даём ему отработать
    await waitFor(() => expect(JSON.parse(localStorage.getItem("cart"))).toEqual([]));
  });

  test("товара не хватило (409) — понятное сообщение, корзина не очищается", async () => {
    server.use(
      http.post("*/api/shop-orders", () =>
        HttpResponse.json(
          {
            error: "Недостаточно товара",
            details: [{ productId: 2, name: "Картофель молодой", available: 1 }],
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    const { onCreated } = renderCart();
    await checkout(user);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Недостаточно товара");
    expect(alert).toHaveTextContent("Картофель молодой: в наличии 1 шт.");
    expect(JSON.parse(localStorage.getItem("cart"))).toHaveLength(2);
    expect(onCreated).not.toHaveBeenCalled();
  });

  test("пока заказ отправляется, кнопка неактивна", async () => {
    server.use(
      http.post("*/api/shop-orders", async () => {
        await delay(200);
        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const { onCreated } = renderCart();
    await checkout(user);
    expect(screen.getByRole("button", { name: /отправляем/i })).toBeDisabled();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(1));
  });

  test("нет связи с сервером — сообщение, корзина сохранена", async () => {
    server.use(http.post("*/api/shop-orders", () => HttpResponse.error()));
    const user = userEvent.setup();
    renderCart();
    await checkout(user);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("cart"))).toHaveLength(2);
  });

  test("не вошёл — вместо формы приглашение войти", () => {
    renderCart({ loggedIn: false });
    expect(screen.queryByRole("button", { name: /оформить заказ/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /войдите/i })).toBeInTheDocument();
  });
});
