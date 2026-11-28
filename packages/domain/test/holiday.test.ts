import { describe, expect, test } from "vite-plus/test";
import { holidayName, holidaysOfCalendar } from "../src/holiday.ts";

const calendar = (...events: ReadonlyArray<ReadonlyArray<string>>): string =>
  [
    "BEGIN:VCALENDAR",
    ...events.flatMap((lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"]),
    "END:VCALENDAR",
  ].join("\r\n");

describe("holiday calendar", () => {
  test("schedule.holiday.10: an event of several days is a red day for each, a folded line is one line, and a calendar that is not one has none", () => {
    const days = holidaysOfCalendar(
      calendar(
        [
          "DTSTART;VALUE=DATE:20260216",
          "DTEND;VALUE=DATE:20260219",
          "DESCRIPTION:공휴일",
          "SUMMARY:설날 연휴",
        ],
        [
          "DTSTART;VALUE=DATE:20260924",
          "DTEND;VALUE=DATE:20260925",
          "DESCRIPTION:공휴일\\n덧붙인 말",
          "SUMMARY:추석\\, 연",
          " 휴",
        ],
        // a time of day, no summary, a day that does not exist, and a remembered day: none is red
        ["DTSTART:20260301T090000Z", "DESCRIPTION:공휴일", "SUMMARY:시각"],
        ["DTSTART;VALUE=DATE:20260302", "DESCRIPTION:공휴일"],
        ["DTSTART;VALUE=DATE:20260230", "DESCRIPTION:공휴일", "SUMMARY:없는 날"],
        ["DTSTART;VALUE=DATE:20260405", "DESCRIPTION:기념일", "SUMMARY:식목일"],
      ),
    );
    expect(days).toEqual([
      { on: "2026-02-16", name: "설날 연휴" },
      { on: "2026-02-17", name: "설날 연휴" },
      { on: "2026-02-18", name: "설날 연휴" },
      { on: "2026-09-24", name: "추석, 연휴" },
    ]);
    expect(holidaysOfCalendar("<html>not a calendar</html>")).toEqual([]);
    expect(holidaysOfCalendar("")).toEqual([]);
  });

  test("schedule.holiday.03: the name tidy-up is the two rules and nothing else", () => {
    expect(holidayName("새해첫날")).toBe("새해 첫날");
    expect(holidayName("쉬는 날 한글날")).toBe("대체공휴일");
    expect(holidayName("추석 (대체공휴일)")).toBe("대체공휴일");
    expect(holidayName("석가탄신일 대체공휴일")).toBe("대체공휴일");
    expect(holidayName("대통령 선거")).toBe("대통령 선거");
    expect(holidayName("쉬는날")).toBe("쉬는날");
  });
});
