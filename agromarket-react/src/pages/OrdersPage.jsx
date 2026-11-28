// src/pages/OrdersPage.jsx — «Мои заказы»: загрузка, пустой список, ошибка, отмена
import React, { useEffect, useState } from "react";
import { apiFetch } from "../api";
import { money } from "./CartPage";

const STATUS = {
  new: "Новый",
  confirmed: "Подтверждён",
  shipped: "Отправлен",
  cancelled: "Отменён",
};

export default function OrdersPage({ createdId }) {
  const [orders, setOrders] = useState(null); // null — ещё грузим
  const [error, setError] = useState("");
  const [cancelError, setCancelError] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch("/shop-orders/my")
      .then((data) => active && setOrders(data))
      .catch((err) => active && setError(err.message || "Не удалось загрузить заказы"));
    return () => {
      active = false;
    };
  }, []);

  async function cancel(id) {
    setCancelError("");
    try {
      await apiFetch(`/shop-orders/${id}/cancel`, { method: "POST" });
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: "cancelled" } : o)));
    } catch (err) {
      setCancelError(err.message);
    }
  }

  return (
    <section aria-labelledby="orders-title" className="auth-panel">
      <h1 id="orders-title">Мои заказы</h1>
      {createdId && <p role="status">Заказ №{createdId} оформлен</p>}
      {cancelError && <p role="alert">{cancelError}</p>}
      {error && <p role="alert">{error}</p>}
      {!error && orders === null && <p role="status">Загрузка заказов…</p>}
      {orders && orders.length === 0 && <p>У вас пока нет заказов.</p>}
      {orders && orders.length > 0 && (
        <ul>
          {orders.map((o) => (
            <li key={o.id} data-testid="order">
              <strong>Заказ №{o.id}</strong> · {STATUS[o.status] ?? o.status} ·{" "}
              {money(o.total)} · {new Date(o.created_at).toLocaleDateString("ru-RU")}
              <br />
              Адрес: {o.address}
              <ul>
                {o.items.map((i) => (
                  <li key={i.productId}>
                    {i.name} — {i.quantity} × {money(i.price)}
                  </li>
                ))}
              </ul>
              {o.status === "new" && (
                <button type="button" onClick={() => cancel(o.id)}>
                  Отменить заказ №{o.id}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
