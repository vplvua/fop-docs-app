import { IntegrationHealthCard } from "@/app/components/integration-health-card";
import { DASHBOARD_INTEGRATIONS, deriveHealth } from "@/lib/dashboard/health";
import { getIntegrationHealth } from "@/lib/observability";
import { getPollingIntervals } from "@/lib/settings";

import { IntervalsForm } from "./intervals-form";

export const metadata = { title: "Інтеграції · Налаштування · ФОП Документи" };

export default async function IntegrationsPage() {
  const [intervals, health] = await Promise.all([getPollingIntervals(), getIntegrationHealth()]);
  const healthByService = new Map(health.map((h) => [h.service, h]));

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-foreground">Інтеграції</h2>

      <div className="grid gap-4 sm:grid-cols-3">
        {DASHBOARD_INTEGRATIONS.map((integration) => (
          <IntegrationHealthCard
            key={integration.service}
            name={integration.name}
            description={integration.description}
            health={deriveHealth(healthByService.get(integration.service))}
          />
        ))}
      </div>

      <div className="rounded-lg border border-border p-4">
        <h3 className="text-sm font-medium text-foreground">Інтервали polling / sync</h3>
        <p className="mb-4 mt-1 text-xs text-muted-foreground">
          Розклад перевіряється кожні 15 хвилин; зміни діють з наступної перевірки. Синхронізація
          Моє ОСББ запускається о 04:00 UTC (06:00 або 07:00 за Києвом) у дні, що відповідають
          вибраному розкладу.
        </p>
        <IntervalsForm defaults={intervals} />
      </div>

      <p className="text-xs text-muted-foreground">
        Токени та credentials налаштовуються через змінні середовища сервісу (Railway) і не
        відображаються тут.
      </p>
    </div>
  );
}
