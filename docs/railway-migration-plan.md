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

## Після переїзду (2026-12-11)

- DNS: CNAME `docs` і TXT `_railway-verify.docs` додано, сертифікат `docs.moeosbb.com` видано.
- Логін паролем перевірено власником.
- Усі три cron-задачі відпрацювали на Railway (`moeosbb-sync`: 480 отримано, 439 зіставлено).
- `dubidoc-poll` триває 22–26 хв (ліміт запитів Дубідок, ~260 актів) і впирався в 5-хвилинний
  ліміт HTTP-edge Railway → cron і кнопка на дашборді тепер запускають опитування у фоні
  (`lib/edo/poll-runner.ts`) і відповідають одразу.
- Auto-deploy: сервісам `web` і `cron` підключено GitHub-джерело (`main`). Спершу не працювало,
  бо Railway GitHub App не мав доступу до репозиторію — доступ надано, тригери створено.
- Прибрано локальні залишки Vercel/Neon (`.vercel/`, env-файли, плагін `vercel` у Claude Code).

## Що лишилось (людина)

1. Видалити Vercel-проєкт `fop-docs-app` (Settings → General → Delete Project).
2. Видалити Neon-базу `neon-fop-docs` (Neon project `odd-tree-94681936`): Vercel → Storage, або
   Neon-консоль. Після цього зʼєднання з Neon ніде не лишається.

Відкат після видалення неможливий; страховка — бекапи тому Railway і дамп
`backups/neon-prod-2026-12-10.dump`.
