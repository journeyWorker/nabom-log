import { describe, expect, test } from "vite-plus/test";
import { bonusCount, type OverrideState, type PlanItemState, recovered } from "../src/index.ts";

const item = (over: Partial<PlanItemState>): PlanItemState => ({
  id: "itm_0193a1b2-0000-7000-8000-000000000001",
  title: "일",
  category: "todo",
  placement: { kind: "date", on: "2026-11-12" },
  outcome: "open",
  chainRoot: "itm_0193a1b2-0000-7000-8000-000000000001",
  chainRootOn: "2026-11-05",
  ...over,
});

describe("insights", () => {
  test("insight.growth.07: a plan that went to someday and back to a day is taken up again, from the whole chain or from its end alone", () => {
    const first = item({
      placement: { kind: "date", on: "2026-11-05" },
      movedTo: { kind: "someday" },
    });
    const parked = item({
      id: "itm_0193a1b2-0000-7000-8000-000000000002",
      placement: { kind: "someday" },
      movedFrom: { id: first.id, on: "2026-11-05" },
      movedTo: { kind: "date", on: "2026-11-12" },
    });
    const end = item({
      id: "itm_0193a1b2-0000-7000-8000-000000000003",
      outcome: "done",
      doneOn: "2026-11-12",
      movedFrom: { id: parked.id },
    });
    expect(recovered([first, parked, end], "2026-11")).toBe(1);
    expect(recovered([end], "2026-11")).toBe(1);
    // a plan taken from someday that never was on a day is not postponed
    const fromSomeday: PlanItemState = {
      id: end.id,
      title: end.title,
      category: end.category,
      placement: end.placement,
      outcome: "done",
      doneOn: "2026-11-12",
      movedFrom: { id: parked.id },
      chainRoot: parked.id,
    };
    expect(recovered([fromSomeday], "2026-11")).toBe(0);
  });

  test("insight.banner.09: the bonus of a month counts a repeat's occurrence done before its day, from one function", () => {
    const early: OverrideState = {
      seriesId: "ser_0193a1b2-0000-7000-8000-000000000001",
      originalDate: "2026-11-26",
      outcome: "done",
      doneOn: "2026-11-25",
    };
    expect(bonusCount([], [], [early], "2026-11")).toBe(1);
    expect(bonusCount([], [], [early], "2026-12")).toBe(0);
    expect(bonusCount([], [], [{ ...early, excluded: true }], "2026-11")).toBe(0);
  });
});
