# АгроМаркет API — ЛР8 + ЛР9 (деплой)

[Общий README с запуском, результатами и скриншотами](../README.md) · [Пошаговый запуск в облаке](../docs/LAB9.md)

Команды: `npm test`, `npm run test:watch`, `npm run test:unit`, `npm run coverage`,
`npm run db:init` (с нуля, **стирает таблицы**), `npm run db:migrate` (безопасно, ничего не удаляет),
`npm run smoke` (проверка живого продакшена), `npm start`.

Для полного прогона тестов нужны PostgreSQL, база `agromarket_test` и `.env.test`. Unit-команда работает без базы.

## Продакшен

- Сайт: https://agromarket-ЛОГИН.vercel.app
- API: https://agromarket-api-ЛОГИН.onrender.com/api/health
- Схема: React (Vercel) → Express (Render, Frankfurt) → PostgreSQL (Neon, Frankfurt)

### Переменные окружения (значения — только в панелях сервисов)

| Переменная | Где задана | Секрет |
|---|---|---|
| DATABASE_URL | Render | да |
| JWT_SECRET | Render | да |
| JWT_EXPIRES_IN | Render | нет |
| NODE_ENV=production | Render | нет |
| CORS_ORIGIN | Render | нет |
| VITE_API_URL | Vercel | нет |
| RENDER_DEPLOY_HOOK_URL | GitHub Secrets | да |
| API_URL, FRONTEND_URL | GitHub Variables | нет |

### Как происходит деплой

1. Изменения — только через Pull Request: CI + ревью.
2. Merge в main → CI: test + frontend → deploy (Render deploy hook, `ref` = SHA коммита) → smoke-тест.
3. React собирается Vercel из main автоматически.
4. Авария: Rollback на Render, затем `git revert` через PR.

### Что изменено для продакшена

- `server.js`: проверка `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` при старте; JWT_SECRET ≥ 32 символов в production; корректное завершение по SIGTERM.
- `app.js`: `trust proxy`, CORS для нескольких адресов через запятую, `/api/health` проверяет базу (503, если она недоступна) и показывает версию (SHA коммита из `RENDER_GIT_COMMIT`), маршрут `/api/categories`.
- `db/pool.js`: лимиты пула, таймауты, обработчик `error` (разрыв соединения не роняет процесс).
- `db/migrate.js`: идемпотентная миграция (`CREATE TABLE IF NOT EXISTS`, администратор через `ON CONFLICT DO NOTHING`). Запускается при каждом старте на Render.
- `db/seed.js`: предохранитель — `db:init` на нелокальной базе отказывает без `--force`. Хост определяется разбором URL, а не поиском слова `localhost` в строке.
- `middleware/errorHandler.js`: 5xx в production наружу — только «Внутренняя ошибка сервера», подробности — в лог; 4xx отдают свой текст.
- `scripts/smoke.js`: ждёт нужную версию, затем 5 проверок живого сайта, ничего не создаёт.
- `.github/workflows/ci.yml`: job `deploy` (только push в main, после test и frontend); `smoke.yml` — ежедневная проверка по расписанию.

## Лабораторная 9 — ответы

> Пункты с `…` зависят от вашего живого развёртывания (адреса, время, значения из панелей) — заполните после выполнения частей 2–7 из [docs/LAB9.md](../docs/LAB9.md).

- **Что напечатал предохранитель seed.js на облачной базе и зачем он нужен:** `Отказ: db:init запущен НЕ на локальной базе — все данные будут удалены. Если база пустая и вы уверены: node db/seed.js --force`. `db:init` делает DROP всех таблиц; на живой базе это стёрло бы пользователей и заявки. Предохранитель заставляет осознанно написать `--force`. (Проверено локально: [лог](../docs/results/lab9/guard-and-migrate.txt).)
- **Почему на Vercel сначала не загрузился каталог и как исправили:** браузер заблокировал ответ по политике CORS — сервер разрешает запросы только с адресов из `CORS_ORIGIN`, а там был только `localhost`. Добавили `https://agromarket-ЛОГИН.vercel.app` (без слэша в конце) в `CORS_ORIGIN` на Render и пересобрали с деплоем.
- **Почему в PR job deploy — skipped; почему каталог не работает на Preview Vercel:** у job `deploy` условие `github.event_name == 'push' && github.ref == 'refs/heads/main'` — в PR код ещё не одобрен, деплоить нельзя. У Preview-версии свой адрес (`…-git-ветка-….vercel.app`), которого нет в `CORS_ORIGIN`, поэтому сервер не отдаёт заголовок `Access-Control-Allow-Origin`.
- **Время конвейера от Merge до зелёного smoke:** … мин
- **Работал ли сайт во время «сломанного» деплоя с JWT_SECRET=123 и почему:** да, работала старая версия. Новая завершилась сразу при старте (`JWT_SECRET слишком короткий…`), не прошла Health Check, и Render не переключил на неё трафик (zero-downtime deploy). Поэтому при неверной конфигурации нужно падать сразу и громко.
- **Rollback или git revert — что сделаю ночью при аварии и что утром:** ночью — Rollback на Render (минута, одна кнопка, возвращает рабочую сборку). Утром — `git revert` через PR с тестами и ревью, чтобы `main` снова совпал с продакшеном (иначе следующий деплой вернёт сломанный код).
- **Аудит (часть 7), пункты 1–7:** … (результат каждой проверки)
- **Холодный старт:** первый ответ … с, повторный … с. Render Free «засыпает» после 15 минут без запросов и просыпается около минуты; Neon Free засыпает через 5 минут, просыпается за доли секунды. Пользователю в этот момент показывается сообщение «Сервер просыпается, это может занять до минуты…» (бонус, реализован в `App.jsx`).
- **Использовал(а) ли ИИ и для чего:** … 

### Проверено локально (до выкладки в облако)

| Проверка | Результат |
|---|---|
| `npm test` | 9 файлов, 56 тестов — PASS (в выводе видны `db:init` и `db:migrate`) |
| `npm run test:unit` | 2 файла, 15 тестов — PASS |
| `npm run coverage` | Lines 94.8%, Branches 77.55% |
| `db:init` на «облачном» адресе без `--force` | отказ, код выхода 1 |
| `db:migrate` дважды подряд | без ошибок, данные на месте |
| Старт без CORS_ORIGIN / JWT_SECRET | `Не заданы переменные окружения: JWT_SECRET, CORS_ORIGIN`, код 1 |
| Production + JWT_SECRET=123 | отказ запуска, код 1 |
| `/api/health` при недоступной базе | 503, `db: unavailable` |
| `smoke` на локальном production-режиме | все 5 проверок пройдены |
| SIGTERM | «завершаем работу», код выхода 0 |
| Лимит входа за прокси (`X-Forwarded-For`) | клиент A — 429 на 6-й попытке, клиент B — не затронут |
| React `npm run build` | успешно |

Логи — в [docs/results/lab9](../docs/results/lab9).

## Заказы (v1.1.0, ЛР13)

Таблица `orders` в проекте занята оптовыми заявками с формы, поэтому заказы корзины хранятся в `shop_orders` / `shop_order_items`, а API — на `/api/shop-orders`. Роли «фермер» нет: продавец — `admin`.

- `POST /api/shop-orders` — оформить заказ (одна транзакция, `SELECT … FOR UPDATE`, 409 со списком при нехватке товара, сумма считается по ценам из базы)
- `GET /api/shop-orders/my` — мои заказы; `GET /api/shop-orders/incoming` — все позиции заказов (admin); `POST /api/shop-orders/:id/cancel` — отмена, остатки возвращаются
- `products.stock` — остаток; задаётся при создании/изменении товара (`POST`/`PUT /api/products`), по умолчанию 0
- Миграция: `db/migrations/013_orders.sql`. Применить к конкретной базе: `npm run db:migrate-sql -- db/migrations/013_orders.sql` (скрипт печатает хост базы). `npm run db:migrate` применяет все файлы из `db/migrations`
- `db/seed_stock.sql` — остатки для базы разработки (**не для продакшена**)
- Тесты: `tests/shopOrders.test.js` (откат, цена из базы, права, гонка, отмена, остатки)

## Лабораторная 13 — ответы

- Что показал тест гонки без `FOR UPDATE` (статусы, ошибка) и почему: …
- Почему цена хранится в `shop_order_items`, а не берётся из `products`: …
- Почему миграция применена до деплоя кода: …
- Фича для итогового проекта и ссылка на issue: …
- Использовал(а) ли ИИ и для чего: …

