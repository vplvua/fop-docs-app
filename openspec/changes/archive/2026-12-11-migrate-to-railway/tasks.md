## 1. Код

- [x] 1.1 `lib/db/index.ts`: `pg` + `drizzle-orm/node-postgres`, один пул, `dbPool` як аліас `db`; прибрати `@neondatabase/serverless`, додати `pg`/`@types/pg`
- [x] 1.2 `force-dynamic` на layout-ах `(dashboard)`, `(queue)`, `(settings)`; підтвердити, що `next build` проходить з недосяжною БД і всі сторінки адмінки `ƒ`
- [x] 1.3 `scripts/migrate.mjs` (runtime-мігратор) + `npm run db:migrate`
- [x] 1.4 `scripts/cron-dispatch.mjs`, `.railway/railway.ts`
- [x] 1.5 Видалити `vercel.ts` і `@vercel/config`; прибрати Vercel/Neon з повідомлень і коментарів (`drizzle.config.ts`, `proxy.ts`, seed-скрипт)
- [x] 1.6 `docker-compose.yml` (Postgres 18, порт 5433), `.env.example`
- [x] 1.7 Unit-тест розкладу диспетчера (які задачі на яку годину)
- [x] 1.8 `npm run qa`

## 2. Railway

- [x] 2.1 Проєкт `fop-docs-app`, сервіс Postgres 18, регіон EU West
- [x] 2.2 Сервіс `web` (деплой `railway up`), змінні середовища, `POSTGRES_URL=${{Postgres.DATABASE_URL}}`
- [x] 2.3 Сервіс `cron` (`APP_URL`, `CRON_SECRET`)
- [x] 2.4 Розклад бекапів тому Postgres (daily + weekly)

## 3. Дані

- [x] 3.1 `pg_dump` прод-гілки Neon (`public`, `drizzle`), копія дампу локально
- [x] 3.2 `pg_restore` у Railway Postgres; звірка кількості рядків по всіх таблицях
- [x] 3.3 Той самий дамп у локальний Docker Postgres для smoke

## 4. Перевірка і перемикання

- [x] 4.1 Smoke на `*.up.railway.app`: сторінки під сесією, PDF акту, cron-ендпоінт без секрету → 401, запуск `cron` → `privatbank-poll` 200
- [x] 4.1a Логін паролем у браузері (людина)
- [x] 4.2 Домен `docs.moeosbb.com`: додано в Railway; CNAME `docs` → `b0g489ck.up.railway.app` замінено
- [x] 4.2a TXT `_railway-verify.docs` для видачі сертифіката (людина)
- [x] 4.3 Перший щогодинний запуск `cron` відпрацював

## 4b. Після переїзду

- [x] 4b.1 `dubidoc-poll`: відповідь 202 + робота у фоні (`after()`), захист від паралельного запуску — запуск тривав 22–26 хв і обривався 5-хвилинним лімітом HTTP-edge Railway (502 у диспетчера)
- [x] 4b.2 Кнопка «Опитати статуси Дубідок»: той самий фоновий запуск (`lib/edo/poll-runner.ts`, спільний захист від паралельного запуску з cron)

## 5. Документація

- [x] 5.1 ADR D-043 (хостинг, переглядає D-034) і D-044 (CI/CD, переглядає D-035); індекс ADR
- [x] 5.2 `docs/operations.md` — переписати під Railway
- [x] 5.3 `AGENTS.md`, `README.md`, `docs/prd.md`, `openspec/project.md`, `tests/mocks/README.md`, `docs/current-state.md`
- [x] 5.4 Після merge у `main`: додати `source: github("vplvua/fop-docs-app")` сервісам `web` і `cron` у `.railway/railway.ts` → `railway config apply` (auto-deploy)
- [x] 5.5 Прибрано локальні залишки Vercel/Neon (`.vercel/`, `.env.vercel-check`, плагін); видалення Vercel-проєкту і Neon-бази в їхніх консолях — за власником (див. `docs/railway-migration-plan.md`)
