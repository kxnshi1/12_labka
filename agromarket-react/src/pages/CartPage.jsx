// src/pages/CartPage.jsx — корзина и оформление заказа
import React, { useState } from "react";
import { apiFetch } from "../api";
import { useCart } from "../context/CartContext";

export const money = (n) => `${Number(n).toLocaleString("ru-RU")} тг`;

export default function CartPage({ user, onNavigate, onCreated }) {
  const { items, setQuantity, clear, total } = useCart();
  const [address, setAddress] = useState("");
  const [error, setError] = useState(null); // { message, details: [] }
  const [sending, setSending] = useState(false);

  if (items.length === 0) {
    return (
      <section aria-labelledby="cart-title" className="auth-panel">
        <h1 id="cart-title">Корзина</h1>
        <p>Корзина пуста.</p>
        <button type="button" onClick={() => onNavigate("catalog")}>
          Перейти в каталог
        </button>
      </section>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      // отправляем только id и количество: цену и сумму считает сервер
      const order = await apiFetch("/shop-orders", {
        method: "POST",
        body: JSON.stringify({
          address,
          items: items.map(({ productId, quantity }) => ({ productId, quantity })),
        }),
      });
      clear();
      onCreated(order.id);
    } catch (err) {
      setError({
        message: err.message || "Не удалось оформить заказ",
        details: err.details ?? [],
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <section aria-labelledby="cart-title" className="auth-panel">
      <h1 id="cart-title">Корзина</h1>
      <table>
        <thead>
          <tr>
            <th>Товар</th>
            <th>Цена</th>
            <th>Количество</th>
            <th>Сумма</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.productId}>
              <td>{i.name}</td>
              <td>{money(i.price)}</td>
              <td>
                <button
                  type="button"
                  aria-label={`Меньше: ${i.name}`}
                  disabled={i.quantity <= 1}
                  onClick={() => setQuantity(i.productId, i.quantity - 1)}
                >
                  −
                </button>
                <span> {i.quantity} </span>
                <button
                  type="button"
                  aria-label={`Больше: ${i.name}`}
                  onClick={() => setQuantity(i.productId, i.quantity + 1)}
                >
                  +
                </button>
              </td>
              <td>{money(i.price * i.quantity)}</td>
              <td>
                <button type="button" onClick={() => setQuantity(i.productId, 0)}>
                  Удалить {i.name}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Итого: <strong data-testid="cart-total">{money(total)}</strong>
      </p>

      {error && (
        <div role="alert">
          <p>{error.message}</p>
          <ul>
            {error.details.map((d, idx) => (
              <li key={d.productId ?? d.field ?? idx}>
                {d.message ?? `${d.name}: в наличии ${d.available} шт.`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {user ? (
        <form onSubmit={handleSubmit} className="auth-form">
          <label htmlFor="address">Адрес доставки</label>
          <input
            id="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
            minLength={5}
          />
          <button type="submit" disabled={sending}>
            {sending ? "Отправляем…" : "Оформить заказ"}
          </button>
        </form>
      ) : (
        <p>
          <button type="button" onClick={() => onNavigate("catalog")}>
            Войдите
          </button>
          , чтобы оформить заказ.
        </p>
      )}
    </section>
  );
}
