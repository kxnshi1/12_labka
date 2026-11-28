import React from "react";
import { render } from "@testing-library/react";
import { CartProvider } from "../context/CartContext";

// В этом проекте нет React Router и AuthProvider: вход живёт в App.jsx.
// Корзина — контекст (ЛР13), поэтому все тесты рендерятся внутри CartProvider.
// Появятся новые провайдеры — добавляйте их здесь, а не в каждый тест.
export function renderWithProviders(ui) {
  return render(<CartProvider>{ui}</CartProvider>);
}
