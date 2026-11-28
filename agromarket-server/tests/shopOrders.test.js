// tests/shopOrders.test.js — заказы корзины: транзакции, остатки, права, гонка (ЛР13)
import { beforeAll, describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app.js";
import { pool } from "../db/pool.js";
import {
  getAdminToken,
  registerBuyer,
  createProduct,
  stockOf,
  bearer,
} from "./helpers.js";

const address = "Астана, ул. Женис, 62";
let admin;
beforeAll(async () => {
  admin = await getAdminToken();
});

const order = (buyer, body) =>
  request(app)
    .post("/api/shop-orders")
    .set("Authorization", bearer(buyer.token))
    .send(body);
const ordersOf = async (buyer) =>
  Number(
    (
      await pool.query("SELECT count(*) FROM shop_orders WHERE buyer_id = $1", [
        buyer.user.id,
      ])
    ).rows[0].count,
  );

describe("POST /api/shop-orders", () => {
  it("создаёт заказ, считает сумму и уменьшает остаток", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10, price: 3500 });
    const res = await order(buyer, {
      items: [{ productId: honey.id, quantity: 2 }],
      address,
    });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(7000);
    expect(res.body.status).toBe("new");
    expect(await stockOf(honey.id)).toBe(8);
  });

  it("цену из запроса игнорирует — считает по базе", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10, price: 3500 });
    const res = await order(buyer, {
      items: [{ productId: honey.id, quantity: 1, price: 1 }],
      address,
      total: 1,
    });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(3500);
  });

  it("одинаковые позиции складывает", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const res = await order(buyer, {
      items: [
        { productId: honey.id, quantity: 2 },
        { productId: honey.id, quantity: 3 },
      ],
      address,
    });
    expect(res.status).toBe(201);
    expect(res.body.items).toEqual([
      expect.objectContaining({ productId: honey.id, quantity: 5 }),
    ]);
    expect(await stockOf(honey.id)).toBe(5);
  });

  it("не хватает одного товара — 409, и НИЧЕГО не меняется (откат)", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const potato = await createProduct(admin, { stock: 1 });
    const res = await order(buyer, {
      items: [
        { productId: honey.id, quantity: 2 },
        { productId: potato.id, quantity: 5 },
      ],
      address,
    });
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([
      expect.objectContaining({ productId: potato.id, available: 1 }),
    ]);
    expect(await stockOf(honey.id)).toBe(10); // мёд не списан, хотя его хватало
    expect(await ordersOf(buyer)).toBe(0);
  });

  it("пустая корзина и количество 0 — 400 с details", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const empty = await order(buyer, { items: [], address });
    expect(empty.status).toBe(400);
    expect(empty.body.details[0]).toMatchObject({
      field: "items",
      message: "Корзина пуста",
    });
    const zero = await order(buyer, {
      items: [{ productId: honey.id, quantity: 0 }],
      address,
    });
    expect(zero.status).toBe(400);
    const noAddress = await order(buyer, {
      items: [{ productId: honey.id, quantity: 1 }],
      address: "  ",
    });
    expect(noAddress.status).toBe(400);
    expect(await stockOf(honey.id)).toBe(10);
  });

  it("несуществующий товар — 404", async () => {
    const buyer = await registerBuyer();
    const res = await order(buyer, {
      items: [{ productId: 2147483000, quantity: 1 }],
      address,
    });
    expect(res.status).toBe(404);
  });

  it("без токена — 401", async () => {
    const honey = await createProduct(admin, { stock: 10 });
    await request(app)
      .post("/api/shop-orders")
      .send({ items: [{ productId: honey.id, quantity: 1 }], address })
      .expect(401);
  });

  it("гонка: последний товар покупают двое одновременно — продаётся один раз", async () => {
    const buyer1 = await registerBuyer("Айгерим");
    const buyer2 = await registerBuyer("Данияр");
    const potato = await createProduct(admin, { stock: 1 });
    // «держим» строку товара в отдельной транзакции, чтобы оба заказа гарантированно
    // пришли в базу одновременно и встали в очередь за блокировкой
    const blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT id FROM products WHERE id = $1 FOR UPDATE", [
        potato.id,
      ]);
      const body = { items: [{ productId: potato.id, quantity: 1 }], address };
      const pending = Promise.all([order(buyer1, body), order(buyer2, body)]);
      await new Promise((r) => setTimeout(r, 300)); // оба запроса дошли до базы и ждут
      await blocker.query("COMMIT");
      const results = await pending;
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await stockOf(potato.id)).toBe(0);
    } finally {
      await blocker.query("ROLLBACK").catch(() => {}); // если тест упал раньше COMMIT
      blocker.release();
    }
  });
});

describe("GET /api/shop-orders/my и /incoming", () => {
  it("покупатель видит только свои заказы", async () => {
    const buyer = await registerBuyer();
    const other = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10, name: "Мёд гречишный" });
    await order(buyer, { items: [{ productId: honey.id, quantity: 1 }], address }).expect(201);
    await order(other, { items: [{ productId: honey.id, quantity: 3 }], address }).expect(201);
    const res = await request(app)
      .get("/api/shop-orders/my")
      .set("Authorization", bearer(buyer.token));
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].items[0]).toMatchObject({
      name: "Мёд гречишный",
      quantity: 1,
      price: 3500,
    });
  });

  it("без токена — 401", async () => {
    await request(app).get("/api/shop-orders/my").expect(401);
  });

  it("администратор видит заказы на товары, покупатель — 403", async () => {
    const buyer = await registerBuyer("Айгерим");
    const honey = await createProduct(admin, { stock: 10, name: "Мёд липовый" });
    await order(buyer, { items: [{ productId: honey.id, quantity: 1 }], address }).expect(201);
    const adminRes = await request(app)
      .get("/api/shop-orders/incoming")
      .set("Authorization", bearer(admin));
    expect(adminRes.status).toBe(200);
    expect(adminRes.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ buyerName: "Айгерим", product: "Мёд липовый", quantity: 1 }),
      ]),
    );
    // контакты покупателя в ответ не попадают
    expect(JSON.stringify(adminRes.body)).not.toMatch(/@test\.kz/);
    await request(app)
      .get("/api/shop-orders/incoming")
      .set("Authorization", bearer(buyer.token))
      .expect(403);
  });
});

describe("POST /api/shop-orders/:id/cancel", () => {
  const cancel = (buyer, id) =>
    request(app)
      .post(`/api/shop-orders/${id}/cancel`)
      .set("Authorization", bearer(buyer.token));

  it("отмена возвращает остаток", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const created = await order(buyer, {
      items: [{ productId: honey.id, quantity: 4 }],
      address,
    }).expect(201);
    expect(await stockOf(honey.id)).toBe(6);
    const res = await cancel(buyer, created.body.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: created.body.id, status: "cancelled" });
    expect(await stockOf(honey.id)).toBe(10);
  });

  it("чужой заказ — 404, остаток не меняется", async () => {
    const owner = await registerBuyer();
    const stranger = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const created = await order(owner, {
      items: [{ productId: honey.id, quantity: 2 }],
      address,
    }).expect(201);
    await cancel(stranger, created.body.id).expect(404);
    expect(await stockOf(honey.id)).toBe(8);
  });

  it("повторная отмена — 409, остаток возвращается один раз", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 10 });
    const created = await order(buyer, {
      items: [{ productId: honey.id, quantity: 3 }],
      address,
    }).expect(201);
    await cancel(buyer, created.body.id).expect(200);
    const again = await cancel(buyer, created.body.id);
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("Заказ уже нельзя отменить");
    expect(await stockOf(honey.id)).toBe(10);
  });

  it("несуществующий и некорректный id — 404", async () => {
    const buyer = await registerBuyer();
    await cancel(buyer, 2147483000).expect(404);
    await cancel(buyer, "abc").expect(404);
  });
});

describe("Остаток товара и удаление", () => {
  it("stock сохраняется при создании, изменяется через PUT и не меняется без него", async () => {
    const product = await createProduct(admin, { stock: 7 });
    expect(product.stock).toBe(7);
    const put = await request(app)
      .put(`/api/products/${product.id}`)
      .set("Authorization", bearer(admin))
      .send({ name: product.name, price: product.price, stock: 15 })
      .expect(200);
    expect(put.body.stock).toBe(15);
    const keep = await request(app)
      .put(`/api/products/${product.id}`)
      .set("Authorization", bearer(admin))
      .send({ name: product.name, price: product.price })
      .expect(200);
    expect(keep.body.stock).toBe(15);
  });

  it("отрицательный остаток — 400", async () => {
    await request(app)
      .post("/api/products")
      .set("Authorization", bearer(admin))
      .send({ name: "Минус", price: 100, stock: -1 })
      .expect(400);
  });

  it("товар, который уже заказывали, удалить нельзя — 409", async () => {
    const buyer = await registerBuyer();
    const honey = await createProduct(admin, { stock: 5 });
    await order(buyer, { items: [{ productId: honey.id, quantity: 1 }], address }).expect(201);
    const res = await request(app)
      .delete(`/api/products/${honey.id}`)
      .set("Authorization", bearer(admin));
    expect(res.status).toBe(409);
  });
});
