import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { OutboxRow } from "~/shared/outbox/index.ts";

const row = (operation: string): OutboxRow => ({
  key: "k",
  owner: "u",
  operation,
  input: {},
  createdAt: 0,
});

/** The module as an app that has just been opened has it: the library that counts the days has not come. */
const opened = () => import("~/entities/plan-item/model/repeat-days.ts");

const daily = ["FREQ=DAILY", "2026-11-28", "2026-11-01", "2026-11-30"] as const;

describe("the days of a repeat that waits on the device as the app opens", () => {
  beforeEach(() => vi.resetModules());

  test("are all there before the first screen is drawn when a repeat waits", async () => {
    for (const operation of ["plan-series.create", "plan-items.repeat"]) {
      vi.resetModules();
      const { repeatDays, repeatDaysFor } = await opened();
      await repeatDaysFor([row("plan-items.create"), row(operation)]);
      expect(repeatDays(...daily)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
    }
  });

  test("are the day it starts on until the library has come, and none in a stretch that day is not in", async () => {
    const { repeatDays, repeatDaysFor } = await opened();
    await repeatDaysFor([row("plan-items.create")]);
    expect(repeatDays(...daily)).toEqual(["2026-11-28"]);
    expect(repeatDays("FREQ=DAILY", "2026-11-28", "2026-12-01", "2026-12-31")).toEqual([]);
  });
});
