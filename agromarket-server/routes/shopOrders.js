// routes/shopOrders.js — заказы покупателей из корзины (ЛР13).
// Не путать с routes/orders.js: там оптовые ЗАЯВКИ с формы на сайте.
import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
const MAX_INT = 2147483647; // предел integer в PostgreSQL

// В проекте нет zod, поэтому проверяем вручную. Формат ошибки — как в ЛР11:
// { error, details: [{ field, message }] }
function validateOrder(body) {
  const details = [];
  const { items, address } = body || {};
  if (!Array.isArray(items) || items.length === 0) {
    details.push({ field: "items", message: "Корзина пуста" });
  } else if (items.length > 50) {
    details.push({ field: "items", message: "Не больше 50 позиций" });
  } else {
    items.forEach((item, i) => {
      const { productId, quantity } = item || {};
      if (!Number.isInteger(productId) || productId < 1 || productId > MAX_INT)
        details.push({ field: `items[${i}].productId`, message: "Некорректный товар" });
      if (!Number.isInteger(quantity) || quantity < 1)
        details.push({ field: `items[${i}].quantity`, message: "Количество — не меньше 1" });
      else if (quantity > 100)
        details.push({ field: `items[${i}].quantity`, message: "Не больше 100 штук одного товара" });
    });
  }
  const addr = typeof address === "string" ? address.trim() : "";
  if (addr.length < 5)
    details.push({ field: "address", message: "Укажите адрес доставки" });
  else if (addr.length > 200)
    details.push({ field: "address", message: "Адрес слишком длинный" });
  return { details, items, address: addr };
}

// POST /api/shop-orders — оформить заказ (одна транзакция: всё или ничего)
router.post("/", requireAuth, async (req, res, next) => {
  const { details, items, address } = validateOrder(req.body);
  if (details.length > 0)
    return res.status(400).json({ error: "Некорректные данные заказа", details });

  // одинаковые товары складываем: [{id 1, 2 шт}, {id 1, 3 шт}] → {id 1: 5 шт}
  const wanted = new Map();
  for (const { productId, quantity } of items)
    wanted.set(productId, (wanted.get(productId) || 0) + quantity);
  const ids = [...wanted.keys()];
  if ([...wanted.values()].some((q) => q > 100))
    return res.status(400).json({
      error: "Некорректные данные заказа",
      details: [{ field: "items", message: "Не больше 100 штук одного товара" }],
    });

  const client = await pool.connect(); // транзакция живёт в ОДНОМ соединении
  try {
    await client.query("BEGIN");
    // FOR UPDATE блокирует строки товаров до COMMIT: второй заказ на тот же товар подождёт.
    // ORDER BY id — все транзакции блокируют строки в одном порядке, взаимной блокировки не будет
    const { rows: products } = await client.query(
      "SELECT id, name, unit, price, stock FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE",
      [ids],
    );
    if (products.length !== ids.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Товар не найден" });
    }
    const shortage = products
      .filter((p) => p.stock < wanted.get(p.id))
      .map((p) => ({ productId: p.id, name: p.name, available: p.stock }));
    if (shortage.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Недостаточно товара", details: shortage });
    }

    // цену берём из базы, а не из запроса: клиенту верить нельзя
    const total = products.reduce((sum, p) => sum + p.price * wanted.get(p.id), 0);
    const {
      rows: [order],
    } = await client.query(
      "INSERT INTO shop_orders (buyer_id, total, address) VALUES ($1, $2, $3) RETURNING id, status, total, address, created_at",
      [req.user.id, total, address],
    );
    for (const p of products) {
      const quantity = wanted.get(p.id);
      await client.query(
        "INSERT INTO shop_order_items (order_id, product_id, quantity, price) VALUES ($1, $2, $3, $4)",
        [order.id, p.id, quantity, p.price],
      );
      await client.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [quantity, p.id]);
    }
    await client.query("COMMIT");

    res.status(201).json({
      ...order,
      items: products.map((p) => ({
        productId: p.id,
        name: p.name,
        unit: p.unit,
        quantity: wanted.get(p.id),
        price: p.price,
      })),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release(); // вернуть соединение в пул — иначе через несколько заказов сервер «зависнет»
  }
});

// GET /api/shop-orders/my — заказы текущего пользователя
router.get("/my", requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.id, o.status, o.total, o.address, o.created_at,
              json_agg(json_build_object('productId', i.product_id, 'name', p.name, 'unit', p.unit,
                       'quantity', i.quantity, 'price', i.price) ORDER BY p.name) AS items
         FROM shop_orders o
         JOIN shop_order_items i ON i.order_id = o.id
         JOIN products p ON p.id = i.product_id
        WHERE o.buyer_id = $1
        GROUP BY o.id
        ORDER BY o.created_at DESC, o.id DESC`,
      [req.user.id],
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// GET /api/shop-orders/incoming — продавец (в проекте это admin) видит все позиции заказов.
// Роли «фермер» в проекте нет: товары создаёт и ведёт admin.
// Контакты покупателя не отдаём: только имя и адрес доставки
router.get("/incoming", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT o.id AS "orderId", o.status, o.created_at, o.address,
              u.name AS "buyerName", p.name AS product, i.quantity, i.price
         FROM shop_order_items i
         JOIN products p ON p.id = i.product_id
         JOIN shop_orders o ON o.id = i.order_id
         JOIN users u ON u.id = o.buyer_id
        ORDER BY o.created_at DESC, o.id DESC, p.name`,
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/shop-orders/:id/cancel — отмена нового заказа, остатки возвращаются (транзакция)
router.post("/:id/cancel", requireAuth, async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > MAX_INT)
    return res.status(404).json({ error: "Заказ не найден" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [order],
    } = await client.query(
      "SELECT id, status FROM shop_orders WHERE id = $1 AND buyer_id = $2 FOR UPDATE",
      [id, req.user.id],
    );
    // чужой заказ — тоже 404, а не 403: не сообщаем постороннему, что такой заказ существует
    if (!order) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Заказ не найден" });
    }
    if (order.status !== "new") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Заказ уже нельзя отменить" });
    }
    await client.query(
      `UPDATE products p SET stock = p.stock + i.quantity
         FROM shop_order_items i
        WHERE i.order_id = $1 AND p.id = i.product_id`,
      [id],
    );
    await client.query("UPDATE shop_orders SET status = 'cancelled' WHERE id = $1", [id]);
    await client.query("COMMIT");
    res.json({ id, status: "cancelled" });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

export default router;
