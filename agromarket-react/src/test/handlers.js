import { http, HttpResponse } from "msw";

// Формат — как у настоящего API проекта: GET /api/products отдаёт МАССИВ строк
// из таблицы products, вход отдаёт { user, token }, ошибки — { error: "..." }
export const products = [
  {
    id: 1,
    name: "Мёд алтайский",
    category: "Мёд",
    price: 4500,
    unit: "кг",
    image: "/images/honey.svg",
    stock: 5,
  },
  {
    id: 2,
    name: "Картофель молодой",
    category: "Овощи",
    price: 550,
    unit: "кг",
    image: "/images/potato.svg",
    stock: 3,
  },
];

export const adminUser = {
  id: 7,
  name: "Айгерим",
  email: "admin@agro.kz",
  role: "admin",
};

// '*' в начале — подходит любой адрес API (localhost:3000, Render ...)
export const handlers = [
  http.get("*/api/products", ({ request }) => {
    const search = new URL(request.url).searchParams.get("search") ?? "";
    const q = search.toLowerCase();
    return HttpResponse.json(
      products.filter((p) => p.name.toLowerCase().includes(q)),
    );
  }),

  http.post("*/api/auth/login", async ({ request }) => {
    const { email, password } = await request.json();
    if (password === "secret123") {
      return HttpResponse.json({
        token: "test-token",
        user: { ...adminUser, email },
      });
    }
    return HttpResponse.json(
      { error: "Неверный email или пароль" },
      { status: 401 },
    );
  }),

  http.get("*/api/auth/me", ({ request }) => {
    if (request.headers.get("Authorization") === "Bearer test-token")
      return HttpResponse.json(adminUser);
    return HttpResponse.json(
      { error: "Недействительный токен" },
      { status: 401 },
    );
  }),

  http.post("*/api/orders", () => HttpResponse.json({ id: 5 }, { status: 201 })),
];
