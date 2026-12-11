"use server";

import { after } from "next/server";

import type { RegenerateAllResult } from "@/lib/acts/regenerate-all";
import { regenerateAllActs } from "@/lib/acts/regenerate-all";
import { startDubidocPoll } from "@/lib/edo/poll-runner";
import type { SyncResult } from "@/lib/external-apis/moeosbb/sync";
import { runMoeosbbSync } from "@/lib/external-apis/moeosbb/sync";

/**
 * Starts the DubiDoc status poll in the background and returns at once: a full
 * poll takes 20+ minutes, so the browser must not wait for it. `started` is
 * false when a poll (manual or cron) is already in flight.
 */
// eslint-disable-next-line require-await -- server actions must be async
export async function triggerDubidocPollAction(): Promise<{
  ok: boolean;
  started?: boolean;
  error?: string;
}> {
  try {
    return { ok: true, started: startDubidocPoll(after, "manual") };
  } catch {
    return { ok: false, error: "Не вдалося запустити опитування статусів Дубідок" };
  }
}

export async function triggerMoeosbbSyncAction(): Promise<{
  ok: boolean;
  result?: SyncResult;
  error?: string;
}> {
  try {
    const result = await runMoeosbbSync();
    return { ok: true, result };
  } catch {
    return { ok: false, error: "Помилка синхронізації з Моє ОСББ" };
  }
}

export async function triggerRegenerateActsAction(): Promise<{
  ok: boolean;
  result?: RegenerateAllResult;
  error?: string;
}> {
  try {
    const result = await regenerateAllActs();
    return { ok: true, result };
  } catch {
    return { ok: false, error: "Помилка перегенерації актів" };
  }
}
