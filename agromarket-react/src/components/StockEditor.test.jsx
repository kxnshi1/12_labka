// src/components/StockEditor.test.jsx
import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "../test/server";
import StockEditor from "./StockEditor";
import { renderWithProviders } from "../test/utils";

const product = { id: 1, name: "Мёд алтайский", price: 4500, unit: "кг", image: "/i.svg", category: "Мёд", stock: 0 };

describe("StockEditor", () => {
  test("отправляет PUT с новым остатком числом и вызывает onSaved", async () => {
    let body;
    server.use(
      http.put("*/api/products/1", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...product, stock: body.stock });
      }),
    );
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderWithProviders(<StockEditor product={product} onSaved={onSaved} />);
    const input = screen.getByLabelText(/остаток/i);
    await user.clear(input);
    await user.type(input, "25");
    await user.click(screen.getByRole("button", { name: /сохранить остаток/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(body).toMatchObject({ name: "Мёд алтайский", price: 4500, stock: 25 });
  });

  test("ошибка сервера показывается, onSaved не вызывается", async () => {
    server.use(
      http.put("*/api/products/1", () =>
        HttpResponse.json({ error: "Поле stock должно быть целым числом ≥ 0" }, { status: 400 }),
      ),
    );
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderWithProviders(<StockEditor product={product} onSaved={onSaved} />);
    await user.click(screen.getByRole("button", { name: /сохранить остаток/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/stock/);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
