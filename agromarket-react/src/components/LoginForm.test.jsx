import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import LoginForm from "./LoginForm";
import { server } from "../test/server";
import { renderWithProviders } from "../test/utils";

async function fillAndSubmit(user, email, password) {
  await user.type(screen.getByLabelText(/email/i), email);
  await user.type(screen.getByLabelText(/пароль/i), password);
  await user.click(screen.getByRole("button", { name: /войти/i }));
}

describe("LoginForm — без сети", () => {
  test("поля связаны с подписями", () => {
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    expect(screen.getByLabelText(/email/i)).toHaveAttribute("type", "email");
    expect(screen.getByLabelText(/пароль/i)).toHaveAttribute(
      "type",
      "password",
    );
  });

  test("пользователь может ввести данные", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);

    await user.type(screen.getByLabelText(/email/i), "farmer@agro.kz");
    expect(screen.getByLabelText(/email/i)).toHaveValue("farmer@agro.kz");
  });

  test("кнопка «Создать аккаунт» переключает на регистрацию с полем «Имя»", async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /создать аккаунт/i }));

    expect(screen.getByRole("heading", { name: "Регистрация" })).toBeVisible();
    expect(screen.getByLabelText("Имя")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /зарегистрироваться/i }),
    ).toBeInTheDocument();
  });
});

describe("LoginForm — ответы API (MSW)", () => {
  test("успешный вход передаёт пользователя и токен в onLogin", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    renderWithProviders(<LoginForm onLogin={onLogin} />);
    await fillAndSubmit(user, "admin@agro.kz", "secret123");

    await waitFor(() => expect(onLogin).toHaveBeenCalledTimes(1));
    const [loggedUser, token] = onLogin.mock.calls[0];
    expect(token).toBe("test-token");
    expect(loggedUser).toMatchObject({ name: "Айгерим", role: "admin" });
  });

  test("неверный пароль (401) — текст ошибки с сервера", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    renderWithProviders(<LoginForm onLogin={onLogin} />);
    await fillAndSubmit(user, "admin@agro.kz", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Неверный email или пароль",
    );
    expect(onLogin).not.toHaveBeenCalled();
  });

  test("слишком много попыток (429) — сообщение из ответа", async () => {
    server.use(
      http.post("*/api/auth/login", () =>
        HttpResponse.json(
          { error: "Слишком много попыток входа. Попробуйте через 15 минут" },
          { status: 429 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    await fillAndSubmit(user, "admin@agro.kz", "secret123");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /слишком много попыток/i,
    );
  });

  test("пока запрос идёт, кнопка заблокирована и повторный клик не шлёт второй запрос", async () => {
    let requests = 0;
    server.use(
      http.post("*/api/auth/login", async () => {
        requests += 1;
        await delay(150);
        return HttpResponse.json({ error: "Неверный email или пароль" }, { status: 401 });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    await fillAndSubmit(user, "admin@agro.kz", "wrong");

    const busyButton = screen.getByRole("button", { name: /подождите/i });
    expect(busyButton).toBeDisabled();
    await user.click(busyButton); // клик по disabled-кнопке ничего не делает

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(requests).toBe(1);
    expect(screen.getByRole("button", { name: /войти/i })).toBeEnabled();
  });

  test("регистрация: 400 от сервера — текст ошибки на странице", async () => {
    server.use(
      http.post("*/api/auth/register", () =>
        HttpResponse.json(
          { error: "Пароль должен быть не короче 8 символов" },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    await user.click(screen.getByRole("button", { name: /создать аккаунт/i }));

    await user.type(screen.getByLabelText("Имя"), "E2E Тестов");
    await user.type(screen.getByLabelText(/email/i), "new@agro.kz");
    await user.type(screen.getByLabelText(/пароль/i), "12345678");
    await user.click(screen.getByRole("button", { name: /зарегистрироваться/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Пароль должен быть не короче 8 символов",
    );
  });

  test("регистрация: e-mail уже занят (409) — сообщение сервера", async () => {
    server.use(
      http.post("*/api/auth/register", () =>
        HttpResponse.json({ error: "Такая запись уже существует" }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    renderWithProviders(<LoginForm onLogin={() => {}} />);
    await user.click(screen.getByRole("button", { name: /создать аккаунт/i }));

    await user.type(screen.getByLabelText("Имя"), "Дубль");
    await user.type(screen.getByLabelText(/email/i), "admin@agro.kz");
    await user.type(screen.getByLabelText(/пароль/i), "12345678");
    await user.click(screen.getByRole("button", { name: /зарегистрироваться/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Такая запись уже существует",
    );
  });
});
