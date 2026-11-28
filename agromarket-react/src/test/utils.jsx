import React from "react";
import { render } from "@testing-library/react";

// В этом проекте нет React Router и контекста авторизации: состояние входа живёт
// в App.jsx. Поэтому обёртка пока тривиальная; когда появятся провайдеры
// (MemoryRouter, AuthProvider), их достаточно добавить здесь, а не в каждый тест.
export function renderWithProviders(ui) {
  return render(ui);
}
