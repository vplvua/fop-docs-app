import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/edo/poll-dubidoc", () => ({
  pollDubidocStatuses: vi.fn(),
}));

import { pollDubidocStatuses } from "@/lib/edo/poll-dubidoc";
import { isDubidocPollRunning, startDubidocPoll } from "@/lib/edo/poll-runner";

const mockPoll = vi.mocked(pollDubidocStatuses);

const RESULT = { total: 2, signed: 1, waiting: 1, deleted: 0, refused: 0, unchanged: 0, errors: 0 };

/** Scheduler that captures the task so the test decides when it runs. */
function captureScheduler() {
  const tasks: (() => Promise<void>)[] = [];
  return { tasks, schedule: (task: () => Promise<void>) => void tasks.push(task) };
}

describe("startDubidocPoll", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as { fopDocsDubidocPollRunning?: boolean }).fopDocsDubidocPollRunning = false;
  });

  it("schedules the poll without running it inline", () => {
    const { tasks, schedule } = captureScheduler();
    expect(startDubidocPoll(schedule, "cron")).toBe(true);
    expect(tasks).toHaveLength(1);
    expect(mockPoll).not.toHaveBeenCalled();
    expect(isDubidocPollRunning()).toBe(true);
  });

  it("refuses to start a second poll while one is in flight", () => {
    const { tasks, schedule } = captureScheduler();
    startDubidocPoll(schedule, "cron");
    expect(startDubidocPoll(schedule, "manual")).toBe(false);
    expect(tasks).toHaveLength(1);
  });

  it("releases the lock when the poll finishes", async () => {
    mockPoll.mockResolvedValueOnce(RESULT);
    const { tasks, schedule } = captureScheduler();
    startDubidocPoll(schedule, "manual");
    await tasks[0]?.();
    expect(mockPoll).toHaveBeenCalledTimes(1);
    expect(isDubidocPollRunning()).toBe(false);
    expect(startDubidocPoll(schedule, "manual")).toBe(true);
  });

  it("releases the lock when the poll throws", async () => {
    mockPoll.mockRejectedValueOnce(new Error("DubiDoc down"));
    const { tasks, schedule } = captureScheduler();
    startDubidocPoll(schedule, "cron");
    await expect(tasks[0]?.()).resolves.toBeUndefined();
    expect(isDubidocPollRunning()).toBe(false);
  });
});
