# ЛР13 — «АгроМаркет» принимает заказы

Код фичи уже в проекте. Здесь — что осталось сделать **руками** (GitHub, Neon, Render, Vercel) и как это проверить.
Проект — один монорепозиторий, поэтому одна ветка и один PR вместо двух.

## 0. Установка и локальный прогон

```bash
# сервер (нужна тестовая база agromarket_test и .env.test, как в ЛР8)
cd agromarket-server
npm install
npm test                      # db:init + db:migrate в globalSetup, затем все тесты, включая shopOrders

# клиент
cd ../agromarket-react
npm install
npm run test:run              # старые тесты ЛР12 + новые тесты корзины и заказов
npm run build
```

Локальная база разработки (если создана до ЛР13):

```bash
cd agromarket-server
npm run db:migrate-sql -- db/migrations/013_orders.sql
npm run db:migrate-sql -- db/migrations/013_orders.sql   # второй раз — тоже без ошибок
npm run db:migrate-sql -- db/seed_stock.sql              # остатки 20 для разработки (НЕ для продакшена)
```

## 1. Issue и ветка (часть 0)

Создайте issue «Заказы» с критериями приёмки из лабы, затем:

```bash
git switch main && git pull
git switch -c feat/orders
git add . && git commit -m "feat: orders (migration, transactional API, cart, tests)"
git push -u origin feat/orders      # PR с текстом «Closes #номер» → ревью напарника
```

## 2. Эксперимент с блокировкой (шаг 3.2)

В `agromarket-server/routes/shopOrders.js` временно уберите `FOR UPDATE` из запроса `SELECT … FROM products`, затем:

```bash
npx vitest run -t "гонка"
```

Запишите статусы ответов и ошибку в консоли сервера (ответ в README). Верните `FOR UPDATE`.

## 3. Релиз v1.1.0 (часть 5) — сначала схема, потом код

1. PR зелёный, напарник одобрил — **пока не сливайте**.
2. Neon → создайте ветку-снимок `before-v1.1.0`.
3. Примените миграцию к продакшену и убедитесь, что скрипт напечатал **хост Neon**:
   ```powershell
   cd agromarket-server
   $env:DATABASE_URL="postgresql://...neon.tech/...?sslmode=require"; node scripts/migrate-sql.js db/migrations/013_orders.sql
   ```
   (На Render `npm run db:migrate` в startCommand тоже применит этот файл — он повторяемый.)
4. Слейте PR → CI → Render/Vercel задеплоятся. Проверьте, что `GET /api/products` на продакшене отдаёт `stock`.
5. Войдите **администратором** на продакшене и задайте остатки в карточках товаров («Остаток» → «Сохранить остаток»). После миграции у всех товаров `stock = 0`, поэтому до этого все «Нет в наличии».
6. Smoke: `BASE_URL=https://agromarket-ЛОГИН.vercel.app npm run e2e:smoke` (в `agromarket-react`).
7. GitHub → Releases → **v1.1.0**: что нового, какую миграцию применить, как откатиться (Instant Rollback; схема совместима назад — только добавления).

Проверка на продакшене: положить товар в корзину, оформить заказ тестовым покупателем, затем отменить его.

## 4. Итоговый проект (часть 6)

Выберите фичу из таблицы лабы, согласуйте с преподавателем и создайте issue по образцу части 0 (5–7 критериев, набросок схемы, эндпоинты, исполнители).
Следующая миграция будет `014_….sql` — просто положите файл в `agromarket-server/db/migrations/`.

## 5. Что отличается от текста лабы

| В лабе | В вашем проекте |
|---|---|
| таблица `orders` | занята оптовыми заявками → `shop_orders`, `shop_order_items` |
| `POST /api/orders` | заявки остались на `/api/orders`, заказы корзины — `/api/shop-orders` |
| роль `farmer`, `farmer_id` | роли `user`/`admin`; «заказы на мои товары» видит `admin` |
| zod, `validate` | ручная валидация в `routes/shopOrders.js` (формат ошибок `{ error, details }`) |
| React Router, `AuthProvider` | экран переключается состоянием в `App.jsx`; `CartProvider` в `main.jsx` |
| `scripts/migrate.js` | `scripts/migrate-sql.js` (имя `db/migrate.js` уже занято) |
