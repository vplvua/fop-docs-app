import { describe, expect, it } from "vitest";

import { jobsForRun } from "@/scripts/cron-schedule.mjs";

const at = (iso: string) => new Date(`2026-12-10T${iso}Z`);

describe("jobsForRun", () => {
  it("runs only the PrivatBank poll on an ordinary hour", () => {
    expect(jobsForRun(at("09:02:00"))).toEqual(["privatbank-poll"]);
  });

  it("adds the DubiDoc poll every six hours", () => {
    for (const hour of ["00", "06", "12", "18"]) {
      expect(jobsForRun(at(`${hour}:01:00`))).toEqual(["privatbank-poll", "dubidoc-poll"]);
    }
  });

  it("adds the MoeOSBB sync at 04:00 UTC, without the DubiDoc poll", () => {
    expect(jobsForRun(at("04:03:00"))).toEqual(["privatbank-poll", "moeosbb-sync"]);
  });

  it("rounds a slightly early or late start to the nearest hour", () => {
    expect(jobsForRun(at("03:58:30"))).toEqual(["privatbank-poll", "moeosbb-sync"]);
    expect(jobsForRun(at("04:20:00"))).toEqual(["privatbank-poll", "moeosbb-sync"]);
    expect(jobsForRun(at("23:59:00"))).toEqual(["privatbank-poll", "dubidoc-poll"]);
  });
});
