import React from "react";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import ContactForm from "./ContactForm";
import { server } from "../test/server";
import { renderWithProviders } from "../test/utils";

async function fillForm(user) {
  await user.type(screen.getByLabelText(/имя/i), "ИП Ферма");
  await user.type(screen.getByLabelText("Email"), "shop@agro.kz");
  await user.type(screen.getByLabelText("Телефон"), "+77001234567");
  await user.type(screen.getByLabelText(/объём заказа/i), "50");
  fireEvent.change(screen.getByLabelText(/дата доставки/i), {
    target: { value: "2026-12-20" },
  });
  await user.click(screen.getByRole("button", { name: /отправить заявку/i }));
}

describe("ContactForm", () => {
  test("успешная заявка: alert с номером заявки и очистка формы", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithProviders(<ContactForm />);
    await fillForm(user);

    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith("Заявка №5 принята!"),
    );
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  test("ошибка сервера (400) — alert с текстом ошибки", async () => {
    server.use(
      http.post("*/api/orders", () =>
        HttpResponse.json(
          { error: "Минимальный объём заказа — 10 кг" },
          { status: 400 },
        ),
      ),
    );
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithProviders(<ContactForm />);
    await fillForm(user);

    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith("Ошибка: Минимальный объём заказа — 10 кг"),
    );
  });
});
