"use server";

import { revalidatePath } from "next/cache";

import { TICK_MINUTES } from "@/lib/cron/due-jobs";
import { logger } from "@/lib/logging";
import { setSettingValue } from "@/lib/settings";

import type { IntegrationActionState } from "./action-state";

function formStr(fd: FormData, key: string): string | undefined {
  const v = fd.get(key);
  if (typeof v !== "string" || v.trim() === "") return undefined;
  return v.trim();
}

export async function updateIntervals(
  _prev: IntegrationActionState,
  formData: FormData,
): Promise<IntegrationActionState> {
  const pbMin = Number(formStr(formData, "privatbankMinutes"));
  const dubHrs = Number(formStr(formData, "dubidocHours"));
  const schedule = formStr(formData, "moeosbbSchedule");

  if (!Number.isInteger(pbMin) || pbMin < TICK_MINUTES || pbMin % TICK_MINUTES !== 0)
    return {
      status: "error",
      message: `Інтервал ПриватБанку має бути кратним ${String(TICK_MINUTES)} хв (не менше ${String(TICK_MINUTES)})`,
    };
  if (!Number.isInteger(dubHrs) || dubHrs < 1)
    return { status: "error", message: "Інтервал Дубідок має бути цілим числом годин ≥ 1" };
  if (!schedule || !["daily", "first", "last", "manual"].includes(schedule))
    return { status: "error", message: "Невірний розклад sync" };

  await Promise.all([
    setSettingValue("privatbank_polling_interval_minutes", pbMin),
    setSettingValue("dubidoc_poll_interval_hours", dubHrs),
    setSettingValue("moeosbb_sync_schedule", schedule),
  ]);

  logger.info(
    { event: "setting.intervals_updated", pbMin, dubHrs, schedule },
    "integration intervals updated",
  );
  revalidatePath("/settings/integrations");
  return { status: "success", message: "Збережено" };
}
