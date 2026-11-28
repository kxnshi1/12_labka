export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === "entity.too.large")
    return res.status(413).json({ error: "Слишком большой запрос" });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ error: "Некорректный JSON в теле запроса" });
  if (err.code === "23505")
    return res.status(409).json({ error: "Такая запись уже существует" });
  if (err.code === "23503")
    return res.status(400).json({ error: "Связанная запись не найдена" });
  if (["23514", "23502", "22P02", "22007", "22008"].includes(err.code))
    return res.status(400).json({ error: "Некорректные данные запроса" });

  const status = err.status || err.statusCode || 500;
  // в лог — всё, включая стек и подробности
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  const isProd = process.env.NODE_ENV === "production";
  // наружу: для 5xx в продакшене — только общая фраза.
  // 4xx — ошибка клиента, её текст можно показать
  res.status(status).json({
    error:
      status >= 500 && isProd ? "Внутренняя ошибка сервера" : err.message,
  });
}
