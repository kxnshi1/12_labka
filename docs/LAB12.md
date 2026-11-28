# ЛР12 — что осталось сделать вручную (GitHub и Vercel)

Код тестов, конфиги и CI уже в проекте. Здесь только то, что требует вашего компьютера и ваших аккаунтов.
Проект — один репозиторий с двумя папками, поэтому команды `npm` выполняются в `agromarket-react`.

## 0. Установка зависимостей (обязательно, один раз)

В архиве нет `node_modules`, а `package-lock.json` ещё не знает про новые пакеты (Vitest, MSW, Playwright, jsdom, Testing Library).
Пока lock-файл не обновлён, `npm ci` — в том числе в GitHub Actions — упадёт с ошибкой про рассинхрон.

```bash
cd agromarket-react
npm install                         # обновит package-lock.json
npx playwright install chromium     # ~150 МБ, один раз
npm run test:run                    # 34 компонентных теста
npm run build                       # сборка должна остаться зелёной
git add package.json package-lock.json
```

**Закоммитьте обновлённый `package-lock.json`** вместе с остальным.

## 1. Локальные проверки

```bash
# терминал 1: API (agromarket-server, база для разработки, не продакшен!)
npm run dev
# терминал 2: E2E
cd agromarket-react
cp .env.e2e.example .env.e2e        # впишите ADMIN_EMAIL / ADMIN_PASSWORD из db:init
npm run e2e                         # 9 тестов; без .env.e2e тесты админа пропускаются
npx playwright show-report
```

- Тест на 429: в `agromarket-server` лимит 5 неудачных входов за 15 минут. Не гоняйте `e2e` в цикле; если упало с 429 — перезапустите локальный API.
- Если Vitest пишет про `AbortSignal`, значит сработала несовместимость jsdom и fetch; в `src/test/setup.js` для неё уже есть обход.
- **Трейс упавшего теста:** поменяйте ожидаемый текст в любом E2E-тесте, запустите `npm run e2e`, откройте `npx playwright show-report` → тест → Trace. Результат — в ответ README.

## 2. Git: ветки и PR (как в ЛР8)

```bash
git switch -c test/frontend
git add .
git commit -m "test: component tests, MSW, e2e Playwright, CI for client"
git push -u origin test/frontend     # → PR → Approve напарника → Squash and merge

git switch main && git pull
git switch -c docs/lab12             # когда впишете время прогона и трейс в README
git add agromarket-react/README.md README.md
git commit -m "docs: testing and lab12 answers"
git push -u origin docs/lab12
```

Красный PR: в отдельной ветке измените ожидаемый текст в одном тесте (например, в `ProductCard.test.jsx`), откройте PR,
убедитесь, что Merge заблокирован, и закройте PR без merge.

Защита `main`: Settings → Branches (Rules) → Require status checks to pass → выберите проверки **`test`** (сервер)
и **`frontend`** (клиент: теперь он запускает `npm run test:run` и сборку).

## 3. Vercel

Сайт уже должен быть на Vercel после ЛР9. Тесты на сборку не влияют: Vercel запускает только `npm run build`.

**Если проект уже подключён к GitHub:** после merge в `main` Vercel сам соберёт и развернёт новую версию. Проверьте во вкладке
Deployments, что деплой зелёный, и откройте сайт.

**Если проекта ещё нет** (или нужно подключить заново):

1. [vercel.com](https://vercel.com) → Add New → Project → выберите репозиторий.
2. **Root Directory: `agromarket-react`**. Framework Preset: Vite. Build Command: `npm run build`, Output Directory: `dist`.
3. Environment Variables: `VITE_API_URL = https://agromarket-api-ЛОГИН.onrender.com/api` (с `/api`, без `/` в конце). Deploy.
4. На Render в переменной `CORS_ORIGIN` должен быть адрес сайта: `https://agromarket-ЛОГИН.vercel.app,http://localhost:5173` (без `/` в конце), затем Save and deploy. Иначе каталог будет пуст из-за CORS.
5. Если меняли `VITE_API_URL` после деплоя, сделайте Redeploy: переменные `VITE_` вшиваются на этапе сборки.

**Smoke на продакшене** (только чтение, ничего не создаёт):

```bash
cd agromarket-react
# bash
BASE_URL=https://agromarket-ЛОГИН.vercel.app npm run e2e:smoke
# PowerShell
$env:BASE_URL="https://agromarket-ЛОГИН.vercel.app"; npm run e2e:smoke
```

Бесплатный Render «спит» и просыпается около минуты: в smoke-тестах уже заложен запас по времени, но лучше открыть
`https://agromarket-api-ЛОГИН.onrender.com/api/health` заранее. Если smoke красный, откатитесь (Vercel → Deployments → Instant Rollback).
Полный `npm run e2e` на продакшене **не запускайте**.

## 4. Что сдавать

- Ссылки на слитые PR (`test/frontend`, `docs/lab12`) с ревью напарника и ссылка на закрытый PR с красным CI.
- Скриншот зелёного запуска GitHub Actions (job `frontend`).
- Демонстрация: `npm run test:run`, `npm run e2e` (или `npx playwright test --ui`), smoke против Vercel, трейс упавшего теста.
- Таблица «пирамида тестов» и ответы в `agromarket-react/README.md` (впишите время прогонов и ответ про трейс).
