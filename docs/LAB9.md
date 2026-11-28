# ЛР9 — что осталось сделать вручную в облаке

Код, миграции, smoke-тест, CI/CD, `vercel.json` уже в проекте. Дальше — только то, что требует ваших аккаунтов.
**Важно:** ваш проект — *один* репозиторий с двумя папками (в методичке — два репозитория), поэтому
в Render и Vercel указывается **Root Directory**. Везде вместо ЛОГИН — ваш логин GitHub латиницей в нижнем регистре.

## 0. Отправьте код в GitHub (по правилам ЛР8: ветки + PR)

```bash
git switch -c feature/lab9
git add .
git commit -m "feat: production config, migrations, smoke test, CD, categories"
git push -u origin feature/lab9      # → Pull Request → Approve напарника → Squash and merge
```

Рекомендуем разбить на несколько PR, как требует методичка (`feature/production-ready`, `feature/cd`,
`feature/categories`, `feature/vercel`, `docs/lab9`) — для сдачи нужны ссылки на слитые PR с ревью.
Файлы `.env.neon`, `.env.smoke` в Git попасть не должны (`git status`).

## 1. Neon (база)

1. New Project → `agromarket`, AWS, **Europe Central 1 (Frankfurt)**. Connect → *Connection pooling* включён → **Copy snippet**.
2. В `agromarket-server` создайте `.env.neon` (шаблон `.env.neon.example`): `DATABASE_URL`, `ADMIN_EMAIL`, длинный `ADMIN_PASSWORD`.
3. Первое заполнение:
   ```bash
   cd agromarket-server
   node --env-file=.env.neon db/seed.js            # предохранитель ОТКАЖЕТ — запишите текст для README
   node --env-file=.env.neon db/seed.js --force    # база пустая — один раз
   node --env-file=.env.neon db/migrate.js         # повторно — ничего не ломается
   ```
4. Neon → SQL Editor: `SELECT name, price FROM products;` и `SELECT email, role FROM users;`.

## 2. Render (API)

New → Web Service → репозиторий проекта.

| Поле | Значение |
|---|---|
| Name | `agromarket-api-ЛОГИН` |
| Branch | `main` |
| Region | Frankfurt (EU Central) |
| **Root Directory** | **`agromarket-server`** (отличие от методички) |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm run db:migrate && npm start` |
| Instance Type | Free |
| Health Check Path | `/api/health` |
| Auto-Deploy | **Off** |

Environment: `NODE_ENV=production`, `DATABASE_URL` (из Neon), `JWT_SECRET` (64 символа:
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`), `JWT_EXPIRES_IN=2h`,
`CORS_ORIGIN=http://localhost:5173` (адрес Vercel добавите в п. 3).

Проверьте: `https://agromarket-api-ЛОГИН.onrender.com/api/health` → `{"status":"ok","db":"ok","version":"…"}`;
version = первые 7 символов последнего коммита `main`. Создайте в Postman окружение «АгроМаркет · production»
(`baseUrl = …onrender.com/api`); Runner для всей коллекции на продакшене **не запускайте**.

## 3. Vercel (React)

1. Add New → Project → репозиторий проекта. **Root Directory: `agromarket-react`**. Framework: Vite, Output: `dist`.
2. Environment Variables: `VITE_API_URL = https://agromarket-api-ЛОГИН.onrender.com/api` → Deploy.
3. Откроется `https://agromarket-ЛОГИН.vercel.app`; каталог будет пуст — **CORS**. На Render измените
   `CORS_ORIGIN` на `https://agromarket-ЛОГИН.vercel.app,http://localhost:5173` (без `/` в конце!) → Save and deploy.
4. Пройдите путь пользователя; напарник со своего телефона регистрируется и оставляет заявку; найдите её в админке и в Neon.
5. Откройте `…vercel.app/несуществующий-путь` и обновите (F5) — работает благодаря `vercel.json`.

## 4. CD в GitHub Actions

Render → Settings → **Deploy Hook** → скопируйте URL. GitHub → Settings → Secrets and variables → Actions:

| Вкладка | Имя | Значение |
|---|---|---|
| Secrets | `RENDER_DEPLOY_HOOK_URL` | URL deploy hook |
| Variables | `API_URL` | `https://agromarket-api-ЛОГИН.onrender.com/api` |
| Variables | `FRONTEND_URL` | `https://agromarket-ЛОГИН.vercel.app` |

Локальная проверка smoke с ноутбука: скопируйте `.env.smoke.example` в `.env.smoke`, затем
`node --env-file=.env.smoke scripts/smoke.js` → 5 зелёных галочек.

Включите защиту `main` и в этом репозитории: обязательные проверки `test` и `frontend` (как в ЛР8).
В PR job `deploy` будет *skipped*; после merge запустится цепочка test + frontend → deploy → smoke.

## 5. Релиз, сломанный деплой, откат (часть 6)

- **Релиз категорий** уже в коде: слейте PR, засеките время от Merge до зелёного smoke, откройте `/api/categories`.
- **Сломанный запуск:** сохраните настоящий `JWT_SECRET` → на Render замените на `123` → Save and deploy →
  смотрите Logs/Events (*Deploy failed*), проверьте, что сайт работает → верните секрет.
- **Откат:** Render → Events → деплой до категорий → Rollback; потом Actions → Re-run all jobs.
  Нет кнопки — `git revert <SHA>` через PR.

## 6. Аудит (часть 7)

```bash
git log --all --oneline -S "neon.tech"       # пусто
git log --all --oneline -S "npg_"            # пусто
```
`/api/products/abc` на продакшене и локально; заголовки (`strict-transport-security`, `x-content-type-options`, нет `x-powered-by`);
`http://…` перенаправляет на https; вход с `Admin12345` → 401; 6 неверных входов → 429 (**делать последним**);
Neon → Backup & Restore — окно восстановления. Холодный старт: через 20 минут простоя замерьте первый и повторный `/api/health`.

## 7. Сдача

Ссылки на сайт и `/api/health` (version = последний коммит main); слитые PR с ревью; Actions: test + frontend → deploy ✓ + лог smoke;
заполненные ответы в `agromarket-server/README.md`; демонстрация с телефона.

## Бонусы, уже сделанные в коде

- «Сервер просыпается…» в `agromarket-react/src/App.jsx` (если каталог не загрузился за 3 секунды);
- ежедневный smoke: `.github/workflows/smoke.yml` (cron + ручной запуск);
- `render.yaml` — Blueprint сервиса (инфраструктура как код; замените ЛОГИН в имени).
Не сделаны (нужны ваши решения/облако): кнопки-фильтры категорий на сайте, отдельная Neon-ветка для Preview.
