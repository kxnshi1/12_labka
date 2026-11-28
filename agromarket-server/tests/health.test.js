import { it, expect } from "vitest";
import request from "supertest";
import app from "../app.js";
it("health: HTTP 200 и подключение к БД", async () => {
  const res = await request(app).get("/api/health");
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ status: "ok", db: "ok" });
  expect(Number.isNaN(Date.parse(res.body.time))).toBe(false);
});
it("сообщает, что база доступна, и показывает версию", async () => {
  const res = await request(app).get("/api/health");
  expect(res.body.db).toBe("ok");
  // локально и в CI нет RENDER_GIT_COMMIT
  expect(res.body.version).toBe("local");
});
it("CORS: разрешённый адрес получает заголовок", async () => {
  const res = await request(app)
    .get("/api/products")
    .set("Origin", "http://localhost:5173");
  expect(res.headers["access-control-allow-origin"]).toBe(
    "http://localhost:5173",
  );
});
it("CORS: чужой Origin не получает заголовок", async () => {
  const res = await request(app)
    .get("/api/products")
    .set("Origin", "https://evil.example");
  expect(res.headers["access-control-allow-origin"]).toBeUndefined();
});
it("неизвестный маршрут: 404", async () => {
  await request(app).get("/missing").expect(404);
});
