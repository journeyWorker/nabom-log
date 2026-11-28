import { describe, expect, test } from "vite-plus/test";
import { bonusCount, completion, type PlanItemState, type StickerState } from "../src/index.ts";

const day = (on: string, extra: Partial<PlanItemState> = {}): PlanItemState => ({
  id: `itm_${on}_${Math.random().toString(36).slice(2)}`,
  title: "일",
  category: "todo",
  placement: { kind: "date", on },
  outcome: "open",
  chainRoot: `itm_${on}`,
  chainRootOn: on,
  ...extra,
});

const twelve = (early: boolean): Array<PlanItemState> =>
  Array.from({ length: 12 }, (_, n) =>
    n === 0 && early
      ? day("2026-11-27", { outcome: "done", doneOn: "2026-11-25" })
      : day(`2026-11-${String(10 + n).padStart(2, "0")}`),
  ).map((item, n) => (n === 0 ? item : { ...item, id: `${item.id}_${n}` }));

const stickerFor = (kind: "planned" | "more", on: string): StickerState => ({
  id: `stk_${on}`,
  routineId: "rtn_x",
  on,
  kind,
});

const NOVEMBER = { from: "2026-11-01", to: "2026-11-30" };

describe("bonus stickers", () => {
  test("routine.more.03: twelve plans with one done early are eleven planned and one acorn", () => {
    const items = twelve(true).map((item, n) =>
      n === 0 ? item : { ...item, placement: { kind: "date" as const, on: "2026-11-30" } },
    );
    const early = items[0];
    if (early === undefined) throw new Error("no plan");
    const planned = completion(items, [], NOVEMBER, "2026-12-31");
    expect(planned.planned).toBe(11);
    expect(bonusCount(items, [], [], "2026-11")).toBe(1);
    // the day it was planned for comes and it does not return to the denominator
    expect(
      completion(items, [], { from: "2026-11-27", to: "2026-11-27" }, "2026-11-28").planned,
    ).toBe(0);
  });

  test("routine.more.04: done on its day or after is no acorn", () => {
    const onTime = day("2026-11-20", { outcome: "done", doneOn: "2026-11-20" });
    const late = day("2026-11-10", { outcome: "done", doneOn: "2026-11-25" });
    expect(bonusCount([onTime, late], [], [], "2026-11")).toBe(0);
    expect(completion([onTime, late], [], NOVEMBER, "2026-11-30").planned).toBe(2);
  });

  test("routine.more.05: taking the acorn off, or reopening the early plan, brings the numbers back", () => {
    const stickers = [stickerFor("more", "2026-11-25")];
    expect(bonusCount([], stickers, [], "2026-11")).toBe(1);
    expect(bonusCount([], [], [], "2026-11")).toBe(0);
    const early = day("2026-11-27", { outcome: "done", doneOn: "2026-11-25" });
    const reopened: PlanItemState = { ...early, outcome: "open" };
    expect(completion([early], [], NOVEMBER, "2026-11-30").planned).toBe(0);
    expect(completion([reopened], [], NOVEMBER, "2026-11-30").planned).toBe(1);
    expect(bonusCount([reopened], [], [], "2026-11")).toBe(0);
  });

  test("routine.more.06: an acorn is counted in the month it was done or stuck in", () => {
    const early = day("2026-12-02", { outcome: "done", doneOn: "2026-11-30" });
    const more = stickerFor("more", "2026-12-01");
    expect(bonusCount([early], [more], [], "2026-11")).toBe(1);
    expect(bonusCount([early], [more], [], "2026-12")).toBe(1);
    expect(bonusCount([early], [stickerFor("planned", "2026-12-01")], [], "2026-12")).toBe(0);
  });
});
