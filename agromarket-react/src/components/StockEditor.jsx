// src/components/StockEditor.jsx — администратор задаёт остаток товара прямо в карточке.
// Нужен, потому что после миграции у всех товаров на продакшене stock = 0.
import React, { useState } from "react";
import { apiFetch } from "../api";

export default function StockEditor({ product, onSaved }) {
  const [value, setValue] = useState(String(product.stock ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // PUT требует name и price, поэтому отправляем товар целиком с новым остатком
      await apiFetch(`/products/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: product.name,
          category: product.category,
          price: product.price,
          unit: product.unit,
          image: product.image,
          stock: Number(value),
        }),
      });
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="stock-editor">
      <label>
        Остаток: {product.name}
        <input
          type="number"
          min="0"
          step="1"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? "Сохранение…" : "Сохранить остаток"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
