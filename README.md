# fop-docs-app

Приватна адмінка ФОПа для автоматичного формування актів виконаних робіт клієнтам сервісу
«Моє ОСББ»: платежі з ПриватБанку → класифікація → акт (PDF) → ЕДО (Дубідок / Вчасно).

Стек: Next.js 16 (App Router), TypeScript, Drizzle ORM + PostgreSQL, Tailwind + shadcn/ui,
`@react-pdf/renderer`. Хостинг — Railway.

## Локальний запуск

```bash
nvm use
npm install
cp .env.example .env.local
docker compose up -d      # Postgres 18 на localhost:5433
npm run db:migrate
npm run dev               # http://localhost:3000
```

## Перевірки

```bash
npm run qa    # lint → design tokens → format → typecheck → tests → build → openspec validate
```

## Документація

- [`AGENTS.md`](AGENTS.md) — правила для AI-агентів і порядок роботи зі змінами.
- [`docs/README.md`](docs/README.md) — карта документації (PRD, доменна модель, ADR).
- [`docs/operations.md`](docs/operations.md) — деплой, міграції, бекапи, cron на Railway.
- [`DESIGN.md`](DESIGN.md) — дизайн-система.
- [`openspec/`](openspec/) — специфікації поведінки і зміни.
