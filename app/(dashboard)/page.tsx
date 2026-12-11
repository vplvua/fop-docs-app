import { count, eq } from "drizzle-orm";
import Link from "next/link";

import { db } from "@/lib/db";
import { acts } from "@/lib/db/schema/acts";
import { payments } from "@/lib/db/schema/payments";
import { DASHBOARD_INTEGRATIONS, deriveHealth } from "@/lib/dashboard/health";
import { getIntegrationHealth } from "@/lib/observability";

import { IntegrationHealthCard } from "../components/integration-health-card";
import { PageContainer } from "../components/page-container";

import { DubidocPollButton } from "./dubidoc-poll-button";
import { MoeosbbSyncButton } from "./moeosbb-sync-button";
import { PrivatbankPollButton } from "./privatbank-poll-button";
import { RegenerateActsButton } from "./regenerate-acts-button";

export const metadata = { title: "Дашборд · ФОП Документи" };

async function countPaymentsByStatus(
  status: (typeof payments.status.enumValues)[number],
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(payments)
    .where(eq(payments.status, status));
  return row?.value ?? 0;
}

async function countActsByStatus(status: (typeof acts.status.enumValues)[number]): Promise<number> {
  const [row] = await db.select({ value: count() }).from(acts).where(eq(acts.status, status));
  return row?.value ?? 0;
}

export default async function DashboardPage() {
  const [health, queued, awaitingReview, awaitingSignature, awaitingClientSign] = await Promise.all(
    [
      getIntegrationHealth(),
      countPaymentsByStatus("in_queue"),
      countPaymentsByStatus("awaiting_review"),
      countActsByStatus("sent_to_edo"),
      countActsByStatus("waiting_for_client_sign"),
    ],
  );

  const healthByService = new Map(health.map((h) => [h.service, h]));

  return (
    <PageContainer>
      <section className="space-y-8">
        <h1 className="text-heading-2 text-foreground">Дашборд</h1>

        <div className="grid gap-4 sm:grid-cols-3">
          {DASHBOARD_INTEGRATIONS.map((integration) => (
            <IntegrationHealthCard
              key={integration.service}
              name={integration.name}
              health={deriveHealth(healthByService.get(integration.service))}
            />
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CounterCard label="Платежів у черзі" value={queued} href="/queue?tab=in_queue" />
          <CounterCard
            label="Платежів на апрув"
            value={awaitingReview}
            href="/queue?tab=awaiting_review"
          />
          <CounterCard
            label="Актів очікують підпису"
            value={awaitingSignature}
            href="/acts?status=sent_to_edo"
          />
          <CounterCard
            label="Очікують підпису клієнта"
            value={awaitingClientSign}
            href="/acts?status=waiting_for_client_sign"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-medium text-foreground">Ручні дії</h2>
          <div className="space-y-3">
            <PrivatbankPollButton />
            <MoeosbbSyncButton />
            <DubidocPollButton />
            <RegenerateActsButton />
          </div>
        </div>
      </section>
    </PageContainer>
  );
}

function CounterCard({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-border bg-card p-6 shadow-sm transition-colors hover:bg-muted"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{value}</p>
    </Link>
  );
}
