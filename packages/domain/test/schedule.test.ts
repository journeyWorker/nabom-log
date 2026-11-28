import { describe, expect, test } from "vite-plus/test";
import {
  completion,
  expandRrule,
  monthlyRrule,
  isCalendarDate,
  nextDay,
  type PlanItemState,
  previousDay,
  recovered,
  todayIn,
} from "../src/index.ts";

const day = (on: string, extra: Partial<PlanItemState> = {}): PlanItemState => ({
  id: `itm_${on}`,
  title: "일",
  category: "todo",
  placement: { kind: "date", on },
  outcome: "open",
  chainRoot: `itm_${on}`,
  chainRootOn: on,
  ...extra,
});

describe("calendar", () => {
  test("schedule.calendar.01: today is the day in the profile's zone, not in UTC", () => {
    // 2026-11-25 16:00 UTC is already the 26th in Seoul
    const at = Date.UTC(2026, 10, 25, 16, 0, 0);
    expect(todayIn("Asia/Seoul", at)).toBe("2026-11-26");
    expect(todayIn("UTC", at)).toBe("2026-11-25");
    expect(todayIn("America/Los_Angeles", at)).toBe("2026-11-25");
    expect(nextDay("2026-11-30")).toBe("2026-12-01");
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2028-03-01")).toBe("2028-02-29");
  });

  test("schedule.calendar.02: only real days are days", () => {
    expect(isCalendarDate("2026-02-29")).toBe(false);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("26-11-01")).toBe(false);
  });

  test("schedule.repeat.01: a short month keeps the plan on its last day, and the last-day rule is its own", () => {
    const span = (byMonthDay: number, from: string, to: string) =>
      expandRrule(monthlyRrule(byMonthDay), "2026-01-01", from, to);
    expect(span(31, "2026-02-01", "2026-02-28")).toEqual(["2026-02-28"]);
    expect(span(31, "2028-02-01", "2028-02-29")).toEqual(["2028-02-29"]);
    expect(span(31, "2026-04-01", "2026-04-30")).toEqual(["2026-04-30"]);
    expect(span(30, "2026-05-01", "2026-05-31")).toEqual(["2026-05-30"]);
    expect(span(30, "2026-02-01", "2026-02-28")).toEqual(["2026-02-28"]);
    expect(span(-1, "2026-05-01", "2026-05-31")).toEqual(["2026-05-31"]);
    expect(span(-1, "2026-06-01", "2026-06-30")).toEqual(["2026-06-30"]);
    // the first day of a repeat is its first occurrence, then the rule; nothing before it and nothing after its UNTIL
    expect(expandRrule(monthlyRrule(15), "2026-01-15", "2026-01-01", "2026-03-31")).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
    ]);
    expect(
      expandRrule(
        "FREQ=MONTHLY;BYMONTHDAY=10;UNTIL=20260509",
        "2026-03-10",
        "2026-01-01",
        "2026-12-31",
      ),
    ).toEqual(["2026-03-10", "2026-04-10"]);
  });
});

describe("the numbers", () => {
  test("schedule.metrics.01: two plans postponed and done elsewhere leave eight in the first days and are taken up again twice", () => {
    const originals = Array.from({ length: 8 }, (_, n) =>
      day(`2026-11-0${n + 1}`, n < 4 ? { outcome: "done", doneOn: `2026-11-0${n + 1}` } : {}),
    );
    const postponed = ["2026-11-09", "2026-11-10"].map((on) =>
      day(on, { movedTo: { kind: "date", on: "2026-11-20" } }),
    );
    const ends = ["2026-11-09", "2026-11-10"].map((from, n) =>
      day(`2026-11-2${n}`, {
        id: `itm_end_${from}`,
        outcome: "done",
        doneOn: `2026-11-2${n}`,
        movedFrom: { id: `itm_${from}`, on: from },
        chainRoot: `itm_${from}`,
        chainRootOn: from,
      }),
    );
    const items = [...originals, ...postponed, ...ends];
    const first = completion(items, [], { from: "2026-11-01", to: "2026-11-10" }, "2026-11-30");
    expect(first).toEqual({ planned: 8, done: 4, open: 4 });
    expect(recovered(items, "2026-11")).toBe(2);
    expect(recovered(items, "2026-12")).toBe(0);
    const later = completion(items, [], { from: "2026-11-11", to: "2026-11-30" }, "2026-11-30");
    expect(later.planned).toBe(2);
  });

  test("schedule.metrics.02: a plan on the someday list, or one done before its day, is in no denominator and not taken up again", () => {
    const someday: PlanItemState = {
      id: "itm_s",
      title: "언젠가",
      category: "todo",
      placement: { kind: "someday" },
      outcome: "open",
      movedFrom: { id: "itm_2026-11-05", on: "2026-11-05" },
      chainRoot: "itm_2026-11-05",
      chainRootOn: "2026-11-05",
    };
    const source = day("2026-11-05", { movedTo: { kind: "someday" } });
    const early = day("2026-11-20", { outcome: "done", doneOn: "2026-11-18" });
    const items = [source, someday, early];
    expect(completion(items, [], { from: "2026-11-01", to: "2026-11-30" }, "2026-11-30")).toEqual({
      planned: 0,
      done: 0,
      open: 0,
    });
    expect(recovered(items, "2026-11")).toBe(0);
  });
});
