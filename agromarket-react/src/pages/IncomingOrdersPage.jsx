// src/pages/IncomingOrdersPage.jsx — «Заказы на мои товары» (для администратора-продавца)
import React, { useEffect, useState } from "react";
import { apiFetch } from "../api";
import { money } from "./CartPage";

export default function IncomingOrdersPage() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch("/shop-orders/incoming")
      .then((data) => active && setRows(data))
      .catch((err) => active && setError(err.message || "Не удалось загрузить заказы"));
    return () => {
      active = false;
    };
  }, []);

  return (
    <section aria-labelledby="incoming-title" className="auth-panel">
      <h1 id="incoming-title">Заказы на мои товары</h1>
      {error && <p role="alert">{error}</p>}
      {!error && rows === null && <p role="status">Загрузка заказов…</p>}
      {rows && rows.length === 0 && <p>Заказов пока нет.</p>}
      {rows && rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Заказ</th>
              <th>Покупатель</th>
              <th>Товар</th>
              <th>Количество</th>
              <th>Цена</th>
              <th>Адрес</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.orderId}-${r.product}`}>
                <td>№{r.orderId}</td>
                <td>{r.buyerName}</td>
                <td>{r.product}</td>
                <td>{r.quantity}</td>
                <td>{money(r.price)}</td>
                <td>{r.address}</td>
                <td>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
