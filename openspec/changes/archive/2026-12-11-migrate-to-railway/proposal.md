## Why

Власник відмовляється від Vercel. Застосунок привʼязаний до нього трьома речами: хостинг, Neon Postgres (через Vercel Marketplace, драйвер `@neondatabase/serverless`) і Vercel Cron. Треба перенести все в один Railway-проєкт із власною базою; простій під час переїзду прийнятний, дані треба зберегти.

## What Changes

- **BREAKING (інфраструктура):** хостинг — Railway (сервіс `web`, авто-деплой з `main`), база — Railway Postgres 18 у приватній мережі.
- Шар БД: `@neondatabase/serverless` + `neon-http`/`neon-serverless` → `pg` + `drizzle-orm/node-postgres`, один пул; `db` і `dbPool` — та сама інстанція.
- Міграції застосовуються автоматично перед кожним деплоєм (`scripts/migrate.mjs` як pre-deploy command), а не вручну проти прод-бази.
- Cron: `vercel.ts` видалено; окремий Railway-сервіс `cron` щогодини запускає `scripts/cron-dispatch.mjs`, який викликає ті самі `/api/cron/*` з `CRON_SECRET`.
- Усі сторінки адмінки рендеряться динамічно (`force-dynamic` на layout-ах `(dashboard)`, `(queue)`, `(settings)`): білд більше не звертається до БД і не заморожує знімок даних.
- Локальна розробка: Postgres 18 у Docker (`docker-compose.yml`) замість dev-гілки Neon.
- Специфікації приведено у відповідність до коду: вимогу про зберігання PDF у Vercel Blob вилучено (PDF рендериться на вимогу, Blob не використовувався).
- Документація: нові ADR D-043 (хостинг) і D-044 (CI/CD), переписаний `docs/operations.md`, оновлені `AGENTS.md`, `docs/prd.md`, `openspec/project.md`, `.env.example`, `README.md`.

## Capabilities

### New Capabilities

- `deployment`: де і як працює система — хостинг, база, застосування міграцій, розклад cron, вимога «білд без доступу до БД».

### Modified Capabilities

- `acts`: PDF рендериться в процесі застосунку (без згадки Vercel Function); вимогу «PDF stored in Vercel Blob» вилучено.
- `moeosbb-sync`: вимогу «Cron registered in vercel.ts» вилучено (розклад — у `deployment`).
- `edo-dubidoc`: вимогу «DubiDoc cron registered in vercel.ts» вилучено (розклад — у `deployment`).

## Impact

- `lib/db/index.ts`, `drizzle.config.ts`, `scripts/seed-classification-test.mjs` — драйвер.
- `app/(dashboard)/layout.tsx`, `app/(queue)/layout.tsx`, `app/(settings)/settings/layout.tsx` — `force-dynamic`.
- Нові: `scripts/migrate.mjs`, `scripts/cron-dispatch.mjs`, `.railway/railway.ts` (Railway IaC; `railway.json` оголошено застарілим), `docker-compose.yml`.
- Видалено: `vercel.ts`; залежності `@neondatabase/serverless`, `@vercel/config`. Додано: `pg`, `@types/pg`.
- Схема БД і міграції не змінюються; дані переносяться `pg_dump` → `pg_restore` (схеми `public` і `drizzle`).
- Зовнішні інтеграції (ПриватБанк, Дубідок, Моє ОСББ), auth, PDF-шаблон, CI — без змін.
