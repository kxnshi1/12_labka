import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { assertTestDatabase } from "./assertTestDatabase.js";
export default function setup() {
  assertTestDatabase();
  if (!process.env.JWT_SECRET) throw new Error("Нужен JWT_SECRET для тестов");
  const options = {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    env: { ...process.env },
    stdio: "inherit",
  };
  // db:init — база с нуля (DROP + CREATE + тестовые данные)
  execFileSync(process.execPath, ["db/seed.js"], options);
  // db:migrate поверх готовой базы ничего не должен ломать (идемпотентность)
  execFileSync(process.execPath, ["db/migrate.js"], options);
}
