import { beforeEach, describe, expect, test } from "vite-plus/test";
import { setDayStart } from "~/shared/lib/day/index.ts";
import {
  addDays,
  daysInMonth,
  formatFullDate,
  formatMonthHead,
  formatMonthTitle,
  formatShort,
  formatShortWeekday,
  isLocalDate,
  isYearMonth,
  lastDayOf,
  monthGrid,
  shiftMonth,
  todayOf,
  msUntilNextDay,
  weekdayOf,
  weekStartOf,
} from "~/shared/lib/dates.ts";

/* these read the axis and the day from midnight, the way a day that begins at 오전 12시 has them (the hour a day begins at is `daystart-axis.test.ts`) */
beforeEach(() => setDayStart(0));

describe("LocalDate arithmetic", () => {
  test("validates real days only", () => {
    expect(isLocalDate("2024-02-29")).toBe(true);
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("2026-4-01")).toBe(false);
    expect(isLocalDate("2026-11-26T00:00")).toBe(false);
    expect(isYearMonth("2026-12")).toBe(true);
    expect(isYearMonth("2026-13")).toBe(false);
    expect(isYearMonth("2026-00")).toBe(false);
  });

  test("adds days across month, year and leap-day edges", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-11-26", 0)).toBe("2026-11-26");
    expect(addDays("2026-11-26", 400)).toBe("2027-12-31");
  });

  test("month lengths and last days", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2024-02")).toBe(29);
    expect(daysInMonth("2100-02")).toBe(28);
    expect(daysInMonth("2026-12")).toBe(31);
    expect(lastDayOf("2024-02")).toBe("2024-02-29");
    expect(lastDayOf("2026-11")).toBe("2026-11-30");
  });

  test("shifts months over the year edge", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-03", -14)).toBe("2025-01");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });

  test("weekdays and the Sunday week start", () => {
    expect(weekdayOf("2026-11-26")).toBe(4);
    expect(weekdayOf("2026-11-22")).toBe(0);
    expect(weekStartOf("2026-11-22")).toBe("2026-11-22");
    expect(weekStartOf("2026-11-28")).toBe("2026-11-22");
    expect(weekStartOf("2027-01-01")).toBe("2026-12-27");
  });

  test("grid: Sunday first, blanks outside the month", () => {
    const grid = monthGrid("2026-11");
    expect(grid).toHaveLength(5);
    expect(grid[0]?.[0]).toBe("2026-11-01");
    expect(grid[0]?.[6]).toBe("2026-11-07");
    expect(grid[4]).toEqual([
      "2026-11-29",
      "2026-11-30",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    const feb = monthGrid("2026-02");
    expect(feb).toHaveLength(4);
    expect(feb.flat().filter((cell) => cell !== undefined)).toHaveLength(28);
    const aug = monthGrid("2026-08"); // starts on a Saturday: six weeks
    expect(aug).toHaveLength(6);
    expect(aug[0]?.filter((cell) => cell !== undefined)).toEqual(["2026-08-01"]);
    expect(aug[0]?.[6]).toBe("2026-08-01");
  });

  test("today follows the profile's zone, not the instant's UTC day", () => {
    expect(todayOf(new Date("2026-11-25T15:30:00Z"))).toBe("2026-11-26");
    expect(todayOf(new Date("2026-11-25T14:59:00Z"))).toBe("2026-11-25");
    expect(todayOf(new Date("2026-11-25T15:30:00Z"), "UTC")).toBe("2026-11-25");
    expect(todayOf(new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
  });

  test("the day ends at the profile's midnight, whatever zone the device is in", () => {
    const minute = 60_000;
    // 23:59 in Seoul is 14:59 UTC: one minute to the next day
    expect(msUntilNextDay(new Date("2026-11-25T14:59:00Z"))).toBe(minute);
    // 00:30 in Seoul: the day has 23h30 left
    expect(msUntilNextDay(new Date("2026-11-25T15:30:00Z"))).toBe(23.5 * 60 * minute);
  });
});

describe("the user's notation", () => {
  test("keeps the strings the screen shows", () => {
    expect(formatMonthTitle("2026-12")).toBe("2026년 12월");
    expect(formatShort("2026-11-26")).toBe("11/26");
    // the head: this year's month by its number, another year's with its year; the whole is the reader's name
    expect(formatMonthHead("2026-10", "2026-11-27")).toBe("10월");
    expect(formatMonthHead("2025-10", "2026-11-27")).toBe("2025년 10월");
    expect(formatMonthHead("2027-01", "2026-11-27")).toBe("2027년 1월");
    expect(formatShortWeekday("2026-11-25")).toBe("11/25 수");
    expect(formatFullDate("2026-11-24")).toBe("11월 24일 화요일");
  });
});
