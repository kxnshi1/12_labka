import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
const router = Router();
const adminOnly = [requireAuth, requireRole("admin")];
function validateProduct(b) {
  if (typeof b.name !== "string" || !b.name.trim())
    return "Поле name обязательно";
  const n = Number(b.price);
  if (
    b.price === undefined ||
    b.price === null ||
    b.price === "" ||
    !Number.isInteger(n) ||
    n < 0
  )
    return "Поле price должно быть целым числом ≥ 0";
  // stock необязателен (при создании по умолчанию 0), но если указан — целое ≥ 0
  if (b.stock !== undefined && b.stock !== null && b.stock !== "") {
    const s = Number(b.stock);
    if (!Number.isInteger(s) || s < 0)
      return "Поле stock должно быть целым числом ≥ 0";
  }
  return null;
}
// null, если остаток не указан
const stockOf = (b) =>
  b.stock === undefined || b.stock === null || b.stock === ""
    ? null
    : Number(b.stock);
router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    "SELECT * FROM products WHERE name ILIKE $1 ORDER BY id",
    [`%${String(req.query.search ?? "")}%`],
  );
  res.json(rows);
});
router.get("/:id", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM products WHERE id=$1", [
    req.params.id,
  ]);
  if (!rows.length) return res.status(404).json({ error: "Товар не найден" });
  res.json(rows[0]);
});
router.post("/", adminOnly, async (req, res) => {
  const b = req.body || {},
    error = validateProduct(b);
  if (error) return res.status(400).json({ error });
  const { rows } = await pool.query(
    "INSERT INTO products(name,category,price,unit,image,stock) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
    [
      b.name,
      b.category ?? null,
      Number(b.price),
      b.unit ?? "кг",
      b.image ?? null,
      stockOf(b) ?? 0,
    ],
  );
  res.status(201).json(rows[0]);
});
router.put("/:id", adminOnly, async (req, res) => {
  const b = req.body || {},
    error = validateProduct(b);
  if (error) return res.status(400).json({ error });
  const { rows } = await pool.query(
    "UPDATE products SET name=$1,category=$2,price=$3,unit=$4,image=$5,stock=COALESCE($6,stock) WHERE id=$7 RETURNING *",
    [
      b.name,
      b.category ?? null,
      Number(b.price),
      b.unit ?? "кг",
      b.image ?? null,
      stockOf(b), // не передали stock — остаток не меняется
      req.params.id,
    ],
  );
  if (!rows.length) return res.status(404).json({ error: "Товар не найден" });
  res.json(rows[0]);
});
router.delete("/:id", adminOnly, async (req, res) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM products WHERE id=$1", [
      req.params.id,
    ]);
    if (!rowCount) return res.status(404).json({ error: "Товар не найден" });
    res.status(204).end();
  } catch (err) {
    // на товар ссылаются позиции заказов (внешний ключ) — удалять нельзя
    if (err.code === "23503")
      return res
        .status(409)
        .json({ error: "Товар есть в заказах — удалить нельзя. Обнулите остаток" });
    throw err;
  }
});
export default router;
