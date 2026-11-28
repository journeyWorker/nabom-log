import { Result } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  canonicalRrule,
  expandRrule,
  type JournalFact,
  monthlyRrule,
  parseRrule,
  replay,
} from "../src/index.ts";

const days = (rrule: string, start: string, from: string, to: string) =>
  expandRrule(rrule, start, from, to);

describe("the examples of RFC 5545 3.8.5.3 that the rules of the app can write", () => {
  test("schedule.rule.17: the days a rule makes are the days the standard lists", () => {
    // Daily for 10 occurrences
    expect(days("FREQ=DAILY;COUNT=10", "1997-09-02", "1997-01-01", "1998-12-31")).toEqual([
      "1997-09-02",
      "1997-09-03",
      "1997-09-04",
      "1997-09-05",
      "1997-09-06",
      "1997-09-07",
      "1997-09-08",
      "1997-09-09",
      "1997-09-10",
      "1997-09-11",
    ]);
    // Daily until December 24, 1997 (the last day is in: a date, not an instant)
    const until = days("FREQ=DAILY;UNTIL=19971224", "1997-09-02", "1997-01-01", "1998-12-31");
    expect([until.at(0), until.at(-1), until.length]).toEqual(["1997-09-02", "1997-12-24", 114]);
    // Every other day
    expect(days("FREQ=DAILY;INTERVAL=2", "1997-09-02", "1997-09-01", "1997-09-12")).toEqual([
      "1997-09-02",
      "1997-09-04",
      "1997-09-06",
      "1997-09-08",
      "1997-09-10",
      "1997-09-12",
    ]);
    // Every 10 days, 5 occurrences
    expect(
      days("FREQ=DAILY;INTERVAL=10;COUNT=5", "1997-09-02", "1997-01-01", "1998-12-31"),
    ).toEqual(["1997-09-02", "1997-09-12", "1997-09-22", "1997-10-02", "1997-10-12"]);
    // Weekly on Tuesday and Thursday for five weeks
    expect(
      days("FREQ=WEEKLY;UNTIL=19971007;BYDAY=TU,TH", "1997-09-02", "1997-01-01", "1998-12-31"),
    ).toEqual([
      "1997-09-02",
      "1997-09-04",
      "1997-09-09",
      "1997-09-11",
      "1997-09-16",
      "1997-09-18",
      "1997-09-23",
      "1997-09-25",
      "1997-09-30",
      "1997-10-02",
      // the standard ends at 00:00 UTC of the 7th, before its 9 o'clock; a repeat that ends on a day has the day
      "1997-10-07",
    ]);
    // Every other week on Monday, Wednesday and Friday
    expect(
      days("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR", "1997-09-02", "1997-09-01", "1997-10-20"),
    ).toEqual([
      "1997-09-03",
      "1997-09-05",
      "1997-09-15",
      "1997-09-17",
      "1997-09-19",
      "1997-09-29",
      "1997-10-01",
      "1997-10-03",
      "1997-10-13",
      "1997-10-15",
      "1997-10-17",
    ]);
    // Monthly on the first Friday for 10 occurrences
    expect(
      days("FREQ=MONTHLY;COUNT=10;BYDAY=1FR", "1997-09-05", "1997-01-01", "1999-12-31"),
    ).toEqual([
      "1997-09-05",
      "1997-10-03",
      "1997-11-07",
      "1997-12-05",
      "1998-01-02",
      "1998-02-06",
      "1998-03-06",
      "1998-04-03",
      "1998-05-01",
      "1998-06-05",
    ]);
    // Monthly on the last Thursday, and yearly on a day
    expect(days("FREQ=MONTHLY;BYDAY=-1TH", "2026-11-26", "2026-11-01", "2027-02-28")).toEqual([
      "2026-11-26",
      "2026-12-31",
      "2027-01-28",
      "2027-02-25",
    ]);
    expect(
      days("FREQ=YEARLY;COUNT=3;BYMONTH=6;BYMONTHDAY=10", "1997-06-10", "1997-01-01", "2005-12-31"),
    ).toEqual(["1997-06-10", "1998-06-10", "1999-06-10"]);
  });
});

describe("the rules the app reads", () => {
  test("schedule.rule.02: a rule that is none of the forms says what it lacks", () => {
    const refusal = (text: string) => {
      const parsed = parseRrule(text);
      return Result.isFailure(parsed) ? parsed.failure : "read";
    };
    expect(refusal("FREQ=WEEKLY")).toBe("a weekly repeat names at least one weekday");
    expect(refusal("FREQ=MONTHLY;BYDAY=5MO")).toBe("there is no fifth weekday: the last one is -1");
    expect(refusal("FREQ=MONTHLY;BYDAY=MO")).toContain("names one weekday with its place");
    expect(refusal("FREQ=HOURLY")).toContain("FREQ is");
    expect(refusal("FREQ=DAILY;BYHOUR=9")).toContain("BYHOUR");
    expect(refusal("FREQ=DAILY;INTERVAL=0")).toContain("INTERVAL is 1 to 99");
    expect(refusal("FREQ=DAILY;COUNT=3;UNTIL=20261231")).toContain("not both");
    expect(refusal("FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=31")).toBe("month 4 has no day 31");
    expect(refusal("nothing")).toContain("KEY=VALUE");
  });

  test("schedule.rule.04: the 29th to the 31st are written with the last day so that no month loses the plan", () => {
    const plain = parseRrule("FREQ=MONTHLY;BYMONTHDAY=31");
    expect(Result.isFailure(plain) && plain.failure).toContain("BYMONTHDAY=31,-1;BYSETPOS=1");
    for (const day of [29, 30, 31]) {
      const made = days(monthlyRrule(day), "2026-01-01", "2026-01-01", "2026-12-31");
      const months = new Set(made.map((each) => each.slice(0, 7)));
      expect(months.size).toBe(12);
      expect(made).toHaveLength(12);
    }
    expect(Result.isSuccess(parseRrule("FREQ=MONTHLY;BYMONTHDAY=-1"))).toBe(true);
  });

  test("a rule has one text: the order of its parts is the same whatever order it was written in", () => {
    expect(canonicalRrule("BYDAY=TH,MO;INTERVAL=2;FREQ=WEEKLY")).toEqual(
      Result.succeed("FREQ=WEEKLY;INTERVAL=2;BYDAY=TH,MO"),
    );
    expect(canonicalRrule("FREQ=DAILY;INTERVAL=1")).toEqual(Result.succeed("FREQ=DAILY"));
  });
});

describe("a repeat of the first version", () => {
  test("schedule.rule.15: the journal's monthly day reads as the rule the migration writes", () => {
    const started = (id: string, byMonthDay: number): JournalFact => ({
      type: "schedule/SeriesStarted",
      subjectKind: "plan-series",
      subjectId: id,
      occurredAt: "2026-01-26",
      cause: undefined,
      payload: JSON.stringify({
        title: "월세",
        category: "fixed",
        rule: { freq: "monthly", byMonthDay },
        start: "2026-01-26",
      }),
    });
    const world = replay([
      started("ser_a", 26),
      started("ser_b", 31),
      started("ser_c", 29),
      started("ser_d", -1),
    ]);
    if (Result.isFailure(world)) throw new Error(world.failure);
    expect([...world.success.series.values()].map((series) => series.rrule)).toEqual([
      "FREQ=MONTHLY;BYMONTHDAY=26",
      "FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1",
      "FREQ=MONTHLY;BYMONTHDAY=29,-1;BYSETPOS=1",
      "FREQ=MONTHLY;BYMONTHDAY=-1",
    ]);
  });
});
