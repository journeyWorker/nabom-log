/**
 * The rules under the one calendar (D63): the months are one strip whose heights are known, the month that has most of the
 * window is the one the head names, and a start and an end are chosen by presses.
 */
import { describe, expect, test } from "vite-plus/test";
import { daysInMonth, firstDayOf, shiftMonth, weekdayOf } from "~/shared/lib/dates.ts";
import {
  SPAN,
  baseMonth,
  blockHeight,
  indexAtOffset,
  indexOfMonth,
  monthAt,
  rangeAt,
  rowOffset,
  stripOf,
  visibleIndex,
  weeksOf,
} from "~/widgets/day-calendar/model/months.ts";
import { nextPicked, standingIn } from "~/widgets/day-calendar/model/selection.ts";

const base = baseMonth("2026-11-29");
const strip = stripOf(base, 96);

describe("app.calendar.12: the months are one strip, one under the other", () => {
  test("app.calendar.12: a hundred years each way, and this month is where it says", () => {
    expect(strip.weeks).toHaveLength(2 * SPAN + 1);
    expect(monthAt(strip, SPAN)).toBe("2026-11");
    expect(indexOfMonth(strip, "2026-11")).toBe(SPAN);
    expect(indexOfMonth(strip, "1900-01")).toBe(0);
    expect(indexOfMonth(strip, "2200-01")).toBe(2 * SPAN);
  });

  test("app.calendar.12: every month is as high as its weeks, and the next begins where it ends with no gap between", () => {
    for (const at of [0, 5, SPAN - 1, SPAN, SPAN + 1, 2 * SPAN]) {
      const month = monthAt(strip, at);
      const weeks = Math.ceil((weekdayOf(firstDayOf(month)) + daysInMonth(month)) / 7);
      expect(weeksOf(month)).toBe(weeks);
      expect(strip.weeks[at]).toBe(weeks);
      if (at < 2 * SPAN)
        expect((strip.offsets[at + 1] ?? 0) - (strip.offsets[at] ?? 0)).toBe(
          blockHeight(weeks, 96),
        );
    }
    // 2026-02 begins on a Sunday and has 28 days: four weeks; 2026-08 begins on a Saturday and has 31: six
    expect(weeksOf("2026-02")).toBe(4);
    expect(weeksOf("2026-08")).toBe(6);
  });

  test("app.calendar.12: the month at an offset is the last that begins at or before it", () => {
    for (const at of [0, 1, 700, SPAN, 2 * SPAN]) {
      const begin = strip.offsets[at] ?? 0;
      expect(indexAtOffset(strip, begin)).toBe(at);
      expect(indexAtOffset(strip, begin + 1)).toBe(at);
      if (at > 0) expect(indexAtOffset(strip, begin - 1)).toBe(at - 1);
    }
  });
});

describe("app.calendar.24: only the months near the window are drawn", () => {
  test("app.calendar.24: only the months near the window are drawn, a buffer over and under", () => {
    const top = strip.offsets[SPAN] ?? 0;
    const near = rangeAt(strip, top, 600, 300);
    expect(near.first).toBeLessThanOrEqual(SPAN);
    expect(near.last).toBeGreaterThanOrEqual(SPAN);
    expect(near.last - near.first).toBeLessThanOrEqual(3);
  });
});

describe("app.calendar.12: what the head names", () => {
  test("app.calendar.12: the month with most of the window is the one the head names", () => {
    const begin = strip.offsets[SPAN] ?? 0;
    expect(visibleIndex(strip, begin, 600)).toBe(SPAN);
    // scrolled until the next month has more of the window than this one
    const next = strip.offsets[SPAN + 1] ?? 0;
    expect(visibleIndex(strip, next - 100, 600)).toBe(SPAN + 1);
    expect(visibleIndex(strip, next - 500, 600)).toBe(SPAN);
  });

  test("app.calendar.12: a day's row is where its week is, under the month's name", () => {
    // 2026-11-01 is a Sunday: the first row; 2026-11-29 is the fifth
    const begin = strip.offsets[SPAN] ?? 0;
    expect(rowOffset(strip, "2026-11-01")).toBe(begin + 32);
    expect(rowOffset(strip, "2026-11-29")).toBe(begin + 32 + 4 * (96 + 3));
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });
});

describe("app.calendar.18: a start and an end are chosen by presses", () => {
  test("app.calendar.18: the first press is the start, a day after it is the end, a press after that starts again", () => {
    const start = nextPicked(undefined, "2026-12-05");
    expect(start).toEqual({ from: "2026-12-05" });
    const range = nextPicked(start, "2026-12-09");
    expect(range).toEqual({ from: "2026-12-05", to: "2026-12-09" });
    expect(nextPicked(range, "2026-12-20")).toEqual({ from: "2026-12-20" });
  });

  test("app.calendar.18: the start and the end are the edges and the days between them are between", () => {
    const range = { from: "2026-12-05", to: "2026-12-09" };
    expect(standingIn(range, "2026-12-05")).toBe("edge");
    expect(standingIn(range, "2026-12-09")).toBe("edge");
    expect(standingIn(range, "2026-12-07")).toBe("between");
    expect(standingIn(range, "2026-12-10")).toBeUndefined();
    expect(standingIn({ from: "2026-12-05" }, "2026-12-06")).toBeUndefined();
    expect(standingIn(undefined, "2026-12-06")).toBeUndefined();
  });
});

describe("app.calendar.19: a day before the start is a new start, not an end", () => {
  test("app.calendar.19: the end is left empty and the same day again keeps the start", () => {
    expect(nextPicked({ from: "2026-12-05" }, "2026-12-01")).toEqual({ from: "2026-12-01" });
    expect(nextPicked({ from: "2026-12-05" }, "2026-12-05")).toEqual({ from: "2026-12-05" });
    expect(nextPicked({ from: "2026-12-05", to: "2026-12-09" }, "2026-12-07")).toEqual({
      from: "2026-12-07",
    });
  });
});
