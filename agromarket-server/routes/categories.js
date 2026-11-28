import { Router } from "express";
import { pool } from "../db/pool.js";
const router = Router();
// GET /api/categories — категории и количество товаров в каждой.
// Товары без категории попадают в «Без категории», чтобы сумма count
// всегда равнялась числу товаров в каталоге
router.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT COALESCE(category, 'Без категории') AS name, COUNT(*)::int AS count
       FROM products
      GROUP BY 1
      ORDER BY 1`,
  );
  res.json(rows);
});
export default router;
