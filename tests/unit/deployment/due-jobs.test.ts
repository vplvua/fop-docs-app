import { describe, expect, it } from "vitest";

import { dueJobs, toTickMultiple } from "@/lib/cron/due-jobs";

const at = (iso: string) => new Date(`2026-12-10T${iso}Z`);
const DEFAULTS = { privatbankMinutes: 60, dubidocHours: 6 };

describe("dueJobs with default intervals", () => {
  it("runs only the PrivatBank poll on an ordinary hour", () => {
    expect(dueJobs(at("09:02:00"), DEFAULTS)).toEqual(["privatbank-poll"]);
  });

  it("runs nothing on a quarter-hour tick", () => {
    for (const minute of ["15", "30", "45"]) {
      expect(dueJobs(at(`09:${minute}:40`), DEFAULTS)).toEqual([]);
    }
  });

  it("adds the DubiDoc poll every six hours", () => {
    for (const hour of ["00", "06", "12", "18"]) {
      expect(dueJobs(at(`${hour}:01:00`), DEFAULTS)).toEqual(["privatbank-poll", "dubidoc-poll"]);
    }
  });

  it("adds the MoeOSBB sync at 04:00 UTC only", () => {
    expect(dueJobs(at("04:03:00"), DEFAULTS)).toEqual(["privatbank-poll", "moeosbb-sync"]);
    expect(dueJobs(at("04:15:00"), DEFAULTS)).toEqual([]);
  });

  it("rounds a slightly early or late start to the nearest tick", () => {
    expect(dueJobs(at("03:58:30"), DEFAULTS)).toEqual(["privatbank-poll", "moeosbb-sync"]);
    expect(dueJobs(at("23:59:00"), DEFAULTS)).toEqual(["privatbank-poll", "dubidoc-poll"]);
    expect(dueJobs(at("09:07:00"), DEFAULTS)).toEqual(["privatbank-poll"]);
    expect(dueJobs(at("09:08:00"), DEFAULTS)).toEqual([]);
  });
});

describe("dueJobs with admin-configured intervals", () => {
  it("polls PrivatBank every 30 minutes", () => {
    const intervals = { privatbankMinutes: 30, dubidocHours: 6 };
    expect(dueJobs(at("09:30:10"), intervals)).toEqual(["privatbank-poll"]);
    expect(dueJobs(at("09:15:10"), intervals)).toEqual([]);
  });

  it("polls PrivatBank on every tick at 15 minutes", () => {
    const intervals = { privatbankMinutes: 15, dubidocHours: 6 };
    for (const minute of ["00", "15", "30", "45"]) {
      expect(dueJobs(at(`09:${minute}:00`), intervals)).toContain("privatbank-poll");
    }
  });

  it("polls DubiDoc at the configured number of hours", () => {
    const intervals = { privatbankMinutes: 60, dubidocHours: 2 };
    expect(dueJobs(at("10:00:00"), intervals)).toContain("dubidoc-poll");
    expect(dueJobs(at("11:00:00"), intervals)).not.toContain("dubidoc-poll");
  });

  it("keeps the MoeOSBB slot independent of the other intervals", () => {
    expect(dueJobs(at("04:00:00"), { privatbankMinutes: 120, dubidocHours: 24 })).toContain(
      "moeosbb-sync",
    );
  });
});

describe("toTickMultiple", () => {
  it("rounds up to a whole number of 15-minute ticks", () => {
    expect(toTickMultiple(15)).toBe(15);
    expect(toTickMultiple(20)).toBe(30);
    expect(toTickMultiple(60)).toBe(60);
  });

  it("never goes below one tick", () => {
    expect(toTickMultiple(1)).toBe(15);
    expect(toTickMultiple(0)).toBe(15);
    expect(toTickMultiple(Number.NaN)).toBe(15);
  });
});
