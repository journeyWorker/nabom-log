import { describe, expect, test } from "vite-plus/test";
import { applyPending } from "~/entities/routine/model/overlay.ts";
import { monthNumbersOf } from "~/pages/calendar/model/month-summary.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";

const row = (operation: string, input: object): OutboxRow => ({
  key: operation,
  owner: "usr_a",
  operation,
  input,
  createdAt: 0,
});

describe("routine.more.08: a take-off that was already made", () => {
  test("routine.more.08: taking off an acorn that is gone ends with no acorn and no error", () => {
    const world = applyPending(
      [
        {
          id: "rtn_a",
          name: "운동",
          color: "green",
          order: 1,
          createdOn: "2026-10-01",
          dayRules: [{ from: "2026-10-01", days: [2] }],
        },
      ],
      [],
      [],
      [
        row("stickers.create", {
          id: "stk_1",
          routineId: "rtn_a",
          on: "2026-11-25",
          today: "2026-11-26",
        }),
        row("stickers.delete", { id: "stk_1", today: "2026-11-26" }),
        row("stickers.delete", { id: "stk_1", today: "2026-11-26" }),
      ],
    );
    expect(world.stickers.size).toBe(0);
  });
});

describe("routine.more.09: an early plan counts once", () => {
  test("routine.more.09: 12 plans, one done before its day: 11 planned, 1 bonus, and the same plan is not in both", () => {
    const planned = Array.from({ length: 11 }, (_, at) => ({
      id: `p${at}`,
      title: `p${at}`,
      category: "todo" as const,
      placement: { kind: "date" as const, on: `2026-11-${String(at + 1).padStart(2, "0")}` },
      outcome: "open" as const,
    }));
    const early = {
      id: "later",
      title: "later",
      category: "todo" as const,
      placement: { kind: "date" as const, on: "2026-11-28" },
      outcome: "done" as const,
      doneOn: "2026-11-26",
    };
    const snapshot: Snapshot = { items: [...planned, early], occurrences: [], series: [] };
    const numbers = monthNumbersOf(snapshot, [], "2026-11", "2026-11-26");
    expect(numbers.planned).toBe(11);
    expect(numbers.bonus).toBe(1);
    expect(numbers.done).toBe(0);
  });
});
