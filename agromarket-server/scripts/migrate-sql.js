// scripts/migrate-sql.js — применить один SQL-файл к базе из DATABASE_URL
// Использование: node scripts/migrate-sql.js db/migrations/013_orders.sql
// Работает и с Neon, psql не нужен. Не путать с db/migrate.js (он применяет ВСЕ миграции).
import "dotenv/config";
import fs from "node:fs";
import pg from "pg";

const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) {
  console.error("Нужны файл миграции и переменная DATABASE_URL (в .env)");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
// посмотрите, КУДА применяете: локальная база, тестовая или Neon
console.log("База:", new URL(process.env.DATABASE_URL).host);
try {
  await client.connect();
  await client.query(fs.readFileSync(file, "utf8"));
  console.log("Применено:", file);
} catch (err) {
  console.error("Ошибка миграции:", err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
