# Міграція Vercel → Railway — журнал

**Виконано:** 2026-12-10 · OpenSpec change `migrate-to-railway` · ADR [D-043](adr/D-043-railway-hosting.md), [D-044](adr/D-044-railway-cicd.md) · Runbook — [`operations.md`](operations.md)

## Що було

Next.js на Vercel; Neon Postgres 17 через Vercel Marketplace (dev- і prod-гілки); три
Vercel Cron-и у `vercel.ts`; домен `docs.moeosbb.com` → Vercel. Vercel Blob у документах
значився, але фактично не використовувався: PDF рендериться на вимогу.

## Що зроблено

| Крок                                                                                         | Результат                                                                |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Драйвер БД `@neondatabase/serverless` → `pg` + `drizzle-orm/node-postgres`                   | `npm run qa` зелений (539 тестів)                                        |
| `force-dynamic` на layout-ах адмінки                                                         | `next build` проходить з недосяжною БД; до цього падав на `/clients/new` |
| Railway-проєкт `fop-docs-app` (EU West): `web`, `Postgres` 18, `cron`; `.railway/railway.ts` | усі три сервіси `SUCCESS`                                                |
| Секрети перенесено у змінні `web`; `CRON_SECRET` згенеровано новий                           | 10 змінних + `POSTGRES_URL` (reference)                                  |
| `pg_dump` прод-гілки Neon (`public`, `drizzle`) → `pg_restore` у Railway                     | кількість рядків у всіх 11 таблицях збігається                           |
| Vercel-проєкт поставлено на паузу (перед увімкненням `cron`)                                 | `docs.moeosbb.com` → 503 до заміни CNAME                                 |
| Після паузи Neon перевірено повторно                                                         | змін після дампу немає                                                   |
| Smoke на `web-production-41ad6f22.up.railway.app`                                            | сторінки 200, PDF акту генерується, cron без секрету → 401               |
| Позачерговий запуск `cron`                                                                   | `privatbank-poll` 200: отримано 4 транзакції, нових 0                    |
| Бекапи тому Postgres                                                                         | daily + weekly                                                           |
| Тимчасовий публічний TCP-проксі до бази                                                      | видалено після restore                                                   |

Дамп Neon на момент переїзду: `backups/neon-prod-2026-12-10.dump` (поза git).

Значення двох змінних узято не з прод-середовища Vercel, бо там вони Sensitive і не
читаються: `DUBIDOC_ORGANIZATION_ID` — з локального `.env.local` (прод-токен Дубідок у
ньому збігається з продом), `MOEOSBB_SYNC_URL` — з preview-середовища (токен збігається з
продом). Обидві перевіряються першим успішним запуском відповідного cron-а.

## Що лишилось

1. **DNS (людина):** у зоні `moeosbb.com` замінити CNAME `docs` на `b0g489ck.up.railway.app`.
   До цього адмінка доступна за `https://web-production-41ad6f22.up.railway.app`.
2. **Логін паролем у браузері** — перевірено лише сесією, створеною напряму в БД.
3. **Перші планові запуски:** `dubidoc-poll` (00/06/12/18 UTC) і `moeosbb-sync` (04:00 UTC) —
   глянути `railway cron list --service cron` і банер здоровʼя на дашборді.
4. **Merge гілки `migrate-to-railway` у `main`**, після чого додати GitHub-джерело сервісам
   у `.railway/railway.ts` (auto-deploy). До merge джерело підключати не можна: `main`
   ще містить код під Neon.
5. **Через 1–2 тижні:** видалити Vercel-проєкт і Neon-інтеграцію, локальні `.vercel/`,
   `.env.vercel-check`, `.env.local.neon-backup`, рядок `NEON_PROD_URL` з `.env.local`;
   вимкнути плагін `vercel` у `.claude/settings.local.json`.

## Відкат

Поки Vercel і Neon не видалені: зняти паузу з Vercel-проєкту, повернути CNAME, зупинити
сервіс `cron` у Railway. Дані, що зʼявились у Railway за цей час, доведеться перенести
назад дампом.
