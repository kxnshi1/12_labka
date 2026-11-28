import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app.js";

describe("GET /api/categories", () => {
  it("возвращает массив категорий с количеством", async () => {
    const res = await request(app).get("/api/categories");
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    // ::int — число, а не строка
    expect(typeof res.body[0].count).toBe("number");
    expect(typeof res.body[0].name).toBe("string");
  });

  it("сумма count равна числу товаров в каталоге", async () => {
    const categories = await request(app).get("/api/categories").expect(200);
    const products = await request(app).get("/api/products").expect(200);
    const total = categories.body.reduce((sum, c) => sum + c.count, 0);
    expect(total).toBe(products.body.length);
  });
});
