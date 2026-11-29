/**
 * The axis of a day that begins at an hour (D65): where a time stands on it, where it is first shown, and that a block never
 * passes midnight (a time is a time of one calendar day).
 */
import { beforeEach, describe, expect, test } from "vite-plus/test";
import {
  axisEnd,
  axisHours,
  axisStart,
  firstSight,
  lastEndFor,
  lengthPx,
  newSlot,
  shownMinutes,
  spanOf,
  toPx,
  toTime,
  HOUR_PX,
} from "~/entities/plan-item/model/day-axis.ts";
import { dragged } from "~/entities/plan-item/model/time-steps.ts";
import { DEFAULT_DAY_START, setDayStart } from "~/shared/lib/day/index.ts";
import { dateOf, msUntilNextDay, todayOf } from "~/shared/lib/dates.ts";
import { minutesNow } from "~/shared/lib/day/index.ts";

beforeEach(() => setDayStart(DEFAULT_DAY_START));

const NOON_9 = new Date(Date.UTC(2026, 11, 10, 3, 0));
/** The time in Seoul on the 10th of December 2026. */
const seoul = (hour: number, minute = 0): Date =>
  new Date(Date.UTC(2026, 11, 10, hour - 9, minute));

describe("app.daystart.03: today is the day the person is in", () => {
  test("app.daystart.03: before six it is yesterday's, at six it is today's, and the calendar date of a moment does not move", () => {
    expect(todayOf(seoul(5, 59))).toBe("2026-12-09");
    expect(todayOf(seoul(6))).toBe("2026-12-10");
    expect(dateOf(seoul(5, 59))).toBe("2026-12-10");
    setDayStart(0);
    expect(todayOf(seoul(0, 1))).toBe("2026-12-10");
    setDayStart(11);
    expect(todayOf(seoul(10, 59))).toBe("2026-12-09");
  });

  test("app.daystart.03: the day changes at the hour the next begins", () => {
    // at 03:00 on the 10th with six: three hours to six o'clock
    expect(msUntilNextDay(seoul(3))).toBe(3 * 3_600_000);
    // at noon: eighteen hours to six the next morning
    expect(msUntilNextDay(NOON_9)).toBe(18 * 3_600_000);
  });

  test("app.daystart.03: the line of now counts from the midnight that began the day, past 1440 in the small hours", () => {
    expect(minutesNow(seoul(12, 30))).toBe(12 * 60 + 30);
    expect(minutesNow(seoul(1, 30))).toBe(1530);
    expect(minutesNow(seoul(6))).toBe(360);
    setDayStart(0);
    expect(minutesNow(seoul(1, 30))).toBe(90);
  });
});

describe("app.daystart.05: the axis", () => {
  test("app.daystart.05: 24 hours from the first, the ones past 23 being the next morning's, and the end is the next start", () => {
    expect(axisStart()).toBe(360);
    expect(axisEnd()).toBe(360 + 1440);
    expect(axisHours()).toHaveLength(24);
    expect(axisHours()[0]).toBe(6);
    expect(axisHours().at(-1)).toBe(29);
    expect(toPx(360)).toBe(0);
    expect(toPx(axisEnd())).toBe(24 * HOUR_PX);
    expect(lengthPx(60)).toBe(HOUR_PX);
  });

  test("app.daystart.05: a time before the hour the day begins at is the next morning's and stands below midnight", () => {
    expect(shownMinutes("07:00")).toBe(420);
    expect(shownMinutes("01:30")).toBe(1440 + 90);
    expect(shownMinutes("05:59")).toBe(1440 + 359);
    expect(toTime(1530)).toBe("01:30");
    expect(toTime(420)).toBe("07:00");
  });
});

describe("app.daystart.09: where the axis is first shown", () => {
  test("app.daystart.09: an hour before now on today, an hour before the first plan on another day, never above the axis", () => {
    expect(firstSight(true, 14 * 60, [])).toBe(13 * 60);
    // one in the morning of the day that began yesterday: 1500 on the axis
    expect(firstSight(true, 1500, [])).toBe(1440);
    // a minute after six: an hour before is above the axis, which begins at six
    expect(firstSight(true, 6 * 60 + 1, [])).toBe(360);
    const block = { entry: {} as never, start: 9 * 60, end: 10 * 60 };
    expect(firstSight(false, 0, [block])).toBe(8 * 60);
  });

  test("app.daystart.10: with nothing on the day it is eight in the morning, and the hour the day begins at when that is later", () => {
    expect(firstSight(false, 0, [])).toBe(8 * 60);
    setDayStart(10);
    expect(firstSight(false, 0, [])).toBe(10 * 60);
  });
});

describe("app.daystart.14: midnight is not passed", () => {
  test("app.daystart.14: what begins before midnight ends before it, what begins after it goes as far as the axis does", () => {
    expect(lastEndFor(23 * 60)).toBe(1435);
    expect(lastEndFor(1440)).toBe(axisEnd());
    // a press at 23:30 gives the half hour that is left
    expect(newSlot(23 * 60 + 30, [])).toEqual({ start: 23 * 60 + 30, end: 1435 });
    // a press at one in the morning (1500) gives an hour
    expect(newSlot(1500, [])).toEqual({ start: 1500, end: 1560 });
  });

  test("app.daystart.14: a plan that is written across the hour the day begins at stops at the end of the axis", () => {
    expect(spanOf("05:00", "07:00")).toEqual({ start: 1440 + 300, end: axisEnd() });
    expect(spanOf("07:00", undefined)).toEqual({ start: 420, end: 480 });
    expect(spanOf("01:00", "02:00")).toEqual({ start: 1500, end: 1560 });
  });

  test("app.daystart.14: a block dragged over midnight does not straddle it, and an end dragged to it stops before it", () => {
    // a one hour block at 22:00 dragged down by three hours: it does not begin before midnight and end after it
    const moved = dragged({ start: 22 * 60, end: 23 * 60 }, "body", 180);
    expect(moved.start >= 1440 || moved.end <= 1435).toBe(true);
    expect(dragged({ start: 22 * 60, end: 23 * 60 }, "end", 600).end).toBeLessThanOrEqual(1435);
    // after midnight the end can follow the axis
    expect(dragged({ start: 1500, end: 1560 }, "end", 600).end).toBeGreaterThan(1560);
    // a start dragged up from after midnight stops at midnight
    expect(dragged({ start: 1500, end: 1560 }, "start", -600).start).toBe(1440);
  });
});
