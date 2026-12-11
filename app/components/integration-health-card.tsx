import type { DerivedHealth } from "@/lib/dashboard/health";

const CARD_STYLES: Record<DerivedHealth["state"], string> = {
  ok: "border-success/30 bg-success/5",
  error: "border-destructive/30 bg-destructive/10",
  unknown: "border-border bg-muted/30",
};

const STATE_LABELS: Record<DerivedHealth["state"], string> = {
  ok: "✓ Працює",
  error: "✗ Помилка",
  unknown: "Ще не запускалось",
};

const STATE_COLORS: Record<DerivedHealth["state"], string> = {
  ok: "text-success-deep",
  error: "text-destructive-deep",
  unknown: "text-muted-foreground",
};

function fmt(date: Date | null): string {
  if (!date) return "—";
  return date.toLocaleString("uk-UA", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Kyiv",
  });
}

/**
 * Live status of one external integration, derived from `integration_health`.
 * Shared by the dashboard and `/settings/integrations` so both always agree.
 */
export function IntegrationHealthCard({
  name,
  description,
  health,
}: {
  name: string;
  description?: string;
  health: DerivedHealth;
}) {
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${CARD_STYLES[health.state]}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{name}</h3>
        <span className={`text-xs font-medium ${STATE_COLORS[health.state]}`}>
          {STATE_LABELS[health.state]}
        </span>
      </div>
      {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      <p className="mt-2 text-xs text-muted-foreground">
        Останній успіх: {fmt(health.lastSuccessAt)}
      </p>
      {health.state === "error" ? (
        <p className="mt-1 text-xs text-destructive-deep">
          {health.lastErrorMessage ?? "Помилка"} · {fmt(health.lastErrorAt)}
        </p>
      ) : null}
    </div>
  );
}
