import React from "react";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import AddProductForm from "./AddProductForm";
import { server } from "../test/server";
import { renderWithProviders } from "../test/utils";

async function fillValid(user) {
  await user.type(screen.getByLabelText("Название"), "Тестовый мёд");
  await user.type(screen.getByLabelText(/цена/i), "3500");
}

describe("AddProductForm", () => {
  test("поля подписаны, единица по умолчанию — «кг»", () => {
    renderWithProviders(<AddProductForm onAdded={() => {}} />);
    expect(screen.getByLabelText("Название")).toBeRequired();
    expect(screen.getByLabelText(/цена/i)).toHaveAttribute("type", "number");
    expect(screen.getByLabelText("Единица")).toHaveValue("кг");
  });

  test("успех: отправляет данные, вызывает onAdded и очищает форму", async () => {
    let body;
    server.use(
      http.post("*/api/products", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 9, ...body }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const onAdded = vi.fn();
    renderWithProviders(<AddProductForm onAdded={onAdded} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    expect(body).toMatchObject({ name: "Тестовый мёд", price: 3500, unit: "кг" });
    expect(typeof body.price).toBe("number"); // цена уходит числом, а не строкой
    expect(screen.getByLabelText("Название")).toHaveValue("");
  });

  test("цена -500: браузерная проверка min=0 не даёт отправить форму", async () => {
    let requests = 0;
    server.use(
      http.post("*/api/products", () => {
        requests += 1;
        return HttpResponse.json({ id: 1 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<AddProductForm onAdded={() => {}} />);
    await user.type(screen.getByLabelText("Название"), "Тест");
    fireEvent.change(screen.getByLabelText(/цена/i), { target: { value: "-500" } });
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(screen.getByLabelText(/цена/i)).toBeInvalid();
    expect(requests).toBe(0);
  });

  test("сервер ответил 400 — текст ошибки в role=alert", async () => {
    server.use(
      http.post("*/api/products", () =>
        HttpResponse.json(
          { error: "Поле price должно быть целым числом ≥ 0" },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    const onAdded = vi.fn();
    renderWithProviders(<AddProductForm onAdded={onAdded} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Поле price должно быть целым числом ≥ 0",
    );
    expect(onAdded).not.toHaveBeenCalled();
  });

  test("403 — у пользователя нет прав: показывается ответ сервера", async () => {
    server.use(
      http.post("*/api/products", () =>
        HttpResponse.json({ error: "Недостаточно прав" }, { status: 403 }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<AddProductForm onAdded={() => {}} />);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Добавить" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Недостаточно прав");
  });
});
