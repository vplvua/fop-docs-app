# Operations runbook — Railway

Операційний посібник: деплой, міграції, змінні, cron, бекапи й відновлення.
Архітектурні рішення — [D-043](adr/D-043-railway-hosting.md) (хостинг) і
[D-044](adr/D-044-railway-cicd.md) (CI/CD).

---

## Що де працює

Railway-проєкт `fop-docs-app`, середовище `production`, регіон EU West (Amsterdam):

| Сервіс     | Що це                                                         | Доступ                                                       |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| `web`      | Next.js (`next start`), pre-deploy `node scripts/migrate.mjs` | `docs.moeosbb.com`, `web-production-41ad6f22.up.railway.app` |
| `Postgres` | PostgreSQL 18, том з бекапами daily + weekly                  | лише приватна мережа (`postgres.railway.internal`)           |
| `cron`     | кожні 15 хв `node scripts/cron-dispatch.mjs`                  | без домену; викликає `web` по HTTPS                          |

Уся конфігурація — у [`.railway/railway.ts`](../.railway/railway.ts). Локальна тека
привʼязана до проєкту командою `railway link` (один раз на машину, після `railway login`).

Локальна розробка використовує окрему базу — Postgres 18 у Docker
(`docker compose up -d`, порт 5433). Прод-база з локальної машини недосяжна.

---

## Деплой коду

- **Основний шлях:** `git push` у `main` → Railway збирає й викочує `web` і `cron`
  (GitHub-джерело в `.railway/railway.ts`).
- **Вручну** (гілка, гаряча правка): `railway up --service web` — деплоїть **локальний
  стан робочої теки**, не git.

Перевірити, що push справді викотився: `railway deployment list --service web` — у
верхньому рядку має бути хеш коміту з `main`. Якщо деплою немає — перепідключити джерело
(`railway service source connect --repo vplvua/fop-docs-app --branch main --service web`,
те саме для `cron`) і перевірити, що Railway GitHub App має доступ до репозиторію
(GitHub → Settings → Applications → Railway → Repository access).

Перед стартом нової версії Railway виконує `node scripts/migrate.mjs`; якщо міграція
падає — деплой зупиняється, працює попередня версія. Нова версія отримує трафік після
успішного `/api/health`.

```bash
railway service status --all      # стан сервісів
railway logs --service web        # логи застосунку (pino JSON)
railway logs --service web --build
```

**Rollback:** `railway redeploy` попереднього деплою (або в UI: Deployments → Redeploy).
Міграції назад не відкочуються — schema-зміни робити additive.

Сервіс `cron` після деплою нічого не запускає — чекає свого розкладу.

---

## Міграції БД

```bash
npm run db:generate     # згенерувати SQL з lib/db/schema (drizzle-kit)
npm run db:migrate      # застосувати локально (scripts/migrate.mjs, POSTGRES_URL з .env.local)
```

На production окремого кроку **немає**: закомічена міграція застосовується автоматично
при наступному деплої. Перевірити — рядок `Migrations up to date (N applied).` у логах
деплою.

---

## Зміни інфраструктури

```bash
railway config plan     # показує, що зміниться; нічого не чіпає
railway config apply    # застосовує
```

`.railway/railway.ts` володіє всім проєктом: ресурс, прибраний з файлу, буде
**видалений**. Якщо план показує `destroy` для `Postgres` або його тому — зупинитися.

### Змінні середовища

Перелік — у `.railway/railway.ts` (секція `env`) і в [`.env.example`](../.env.example).
Секрети позначені `preserve()`: значення живе лише в Railway.

```bash
railway variable list --service web                                   # імена й значення
printf '%s' "$VALUE" | railway variable set KEY --stdin --service web  # задати / змінити
```

Нова змінна: спершу задати значення командою вище, потім додати `KEY: preserve()` у
`.railway/railway.ts` і `railway config apply`. Зміна змінної перезапускає сервіс.

`CRON_SECRET` сервіс `cron` бере посиланням на `web.CRON_SECRET` — міняти лише у `web`.

---

## Cron

Railway дозволяє один розклад на сервіс, тому `cron` стартує кожні 15 хвилин
(`*/15 * * * *`, UTC), питає у `web`, що зараз треба запустити (`GET /api/cron/due`,
логіка — [`lib/cron/due-jobs.ts`](../lib/cron/due-jobs.ts)), і викликає ці ендпоінти.
Інтервали задаються в адмінці: **Налаштування → Інтеграції**; зміни діють з наступного
запуску, без деплою.

| Ендпоінт                    | Коли (типові налаштування)                             | Налаштування                   |
| --------------------------- | ------------------------------------------------------ | ------------------------------ |
| `/api/cron/privatbank-poll` | щогодини                                               | «ПриватБанк (хв.)», кратне 15  |
| `/api/cron/dubidoc-poll`    | 00, 06, 12, 18 UTC                                     | «Дубідок (год.)»               |
| `/api/cron/moeosbb-sync`    | 04:00 UTC (handler ще перевіряє розклад з налаштувань) | «Моє ОСББ sync» (день, не час) |

Більшість запусків нічого не викликають (у логах `cron.due` з порожнім `jobs`) — це норма.

```bash
railway cron list --service cron          # останні запуски і їхній статус
railway cron run --service cron --yes     # позачерговий запуск
railway logs --service cron               # що саме викликалось і з яким статусом
```

`dubidoc-poll` відповідає `202` одразу і працює у фоні: Дубідок обмежує частоту запитів,
тож опитування ~260 актів триває 20+ хвилин — довше за 5-хвилинний ліміт HTTP-edge
Railway. Результат — подія `cron.dubidoc_poll` у логах `web` і банер на дашборді.

Запуск зі статусом, відмінним від успішного, означає, що хоча б один ендпоінт відповів
не-2xx — деталі в логах `cron` (`cron.dispatch`) і `web` (`cron.*_error`). Усі три задачі
ідемпотентні, а на дашборді є кнопки ручного запуску.

---

## Бекапи і відновлення

Том `Postgres` бекапиться Railway за розкладом: **daily** (зберігається ~6 днів) і
**weekly** (~27 днів).

```bash
railway postgres pitr schedule list --service Postgres
railway postgres pitr backup --help       # позаплановий бекап / список / відновлення
```

### Ручний дамп (перед ризикованою операцією з даними)

База не має публічної адреси, тому на час дампу створюється TCP-проксі:

```bash
railway tcp-proxy create --port 5432 --service Postgres
railway variable list --service Postgres --json   # PGUSER, PGPASSWORD, RAILWAY_TCP_PROXY_DOMAIN/PORT
docker run --rm -e U="postgresql://USER:PASS@HOST:PORT/railway" -v "$PWD/backups:/out" postgres:18 \
  sh -c 'pg_dump -Fc --no-owner --no-acl -n public -n drizzle -f /out/railway-$(date +%F).dump "$U"'
railway tcp-proxy list --service Postgres --json  # взяти id
railway tcp-proxy delete <id> --service Postgres --yes
```

`backups/` у `.gitignore`. Проксі після дампу **видаляти** — інакше база лишається
відкритою в інтернет (хай і з паролем).

### Відновлення з дампу

У порожню базу (нова або після `drop schema public cascade; drop schema drizzle cascade;
create schema public;`):

```bash
docker run --rm -e U="postgresql://…" -v "$PWD/backups:/in:ro" postgres:18 \
  sh -c 'pg_restore --no-owner --no-acl -d "$U" /in/<файл>.dump'
```

Єдина очікувана помилка — `schema "public" already exists`. Журнал міграцій
(`drizzle.__drizzle_migrations`) приїжджає з дампом, тож наступний деплой нічого зайвого
не застосує. Локальну базу відновлювати так само через
`docker compose exec -T postgres pg_restore --no-owner --no-acl -U fop_docs -d fop_docs < backups/<файл>.dump`.

---

## Домен

`docs.moeosbb.com` — custom domain сервісу `web`. У зоні `moeosbb.com` (DNS-панель хостингу)
потрібні **два** записи:

| Тип   | Імʼя                   | Значення                                |
| ----- | ---------------------- | --------------------------------------- |
| CNAME | `docs`                 | `b0g489ck.up.railway.app`               |
| TXT   | `_railway-verify.docs` | `railway-verify=…` (див. команду нижче) |

Без TXT-запису Railway не підтверджує володіння доменом і не видає сертифікат — браузер
показує попередження про чужий сертифікат (`*.up.railway.app`).

```bash
railway domain status docs.moeosbb.com --service web
```

---

## Зміна назв послуг на актах

Назви послуг (рядок опису на акті) редагуються в адмінці:
**Налаштування → Тарифи** (послуга «доступ») і **Налаштування → Ціни СМС**
(послуга «інтернет-розсилка»). Зберігаються в `settings` під ключем `service_names`;
без значення діють дефолтні формулювання — поведінка незмінна, поки адмін не відредагує.

- **Нові акти** підхоплюють змінену назву одразу.
- **Вже видані акти** зберігають стару назву, доки не запустити
  **«Перегенерувати всі акти»** (Дашборд → «Ручні дії») — перегенерація
  перераховує `service_description` з поточних назв. Перегенерація ідемпотентна, але торкається й уже підписаних /
  відправлених в ЕДО актів (перезаписує PDF-маркер, повторно в ЕДО **не** відправляє).

---

---

## Правило для змін поведінки

Код і міграція їдуть одним деплоєм: міграція застосовується перед стартом нової версії.
Тому schema-зміна має бути сумісною з **попередньою** версією коду (additive: нова
nullable-колонка, нова таблиця), інакше між міграцією і перемиканням трафіку стара
версія впаде.

**Фінальна перевірка** — відкрий відповідну сторінку на проді й переконайся, що зміна
видима в реальному UI, а не лише в БД.
