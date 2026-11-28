import { describe, expect, test } from "vite-plus/test";
import { calendarFiles } from "../src/calendar-file.ts";
import type { OverrideState, PlanItemState, SeriesState } from "../src/schedule/state.ts";

const item = (id: string, rest: Partial<PlanItemState>): PlanItemState => ({
  id: `itm_${id}`,
  title: id,
  category: "todo",
  placement: { kind: "date", on: "2026-11-26" },
  outcome: "open",
  chainRoot: `itm_${id}`,
  ...rest,
});

describe("the calendar file of a plan with a time, days and a memo", () => {
  test("schedule.time.17: a time is a floating start and an end, days end on their last day, a memo is the description, all day is the date alone", () => {
    const { calendar } = calendarFiles(
      {
        items: [
          item("timed", {
            when: { kind: "timed", start: "19:30", end: "21:30" },
            memo: "합정 책방\nhttps://example.com/a;b",
          }),
          item("open-ended", { when: { kind: "timed", start: "08:05" } }),
          item("trip", { when: { kind: "span", to: "2026-11-28" } }),
          item("plain", {}),
        ],
        series: [],
        overrides: [],
      },
      Date.UTC(2026, 10, 26),
    );
    const part = (id: string) =>
      calendar.split("BEGIN:VTODO").find((each) => each.includes(`SUMMARY:${id}`)) ?? "";
    expect(part("timed")).toContain("DTSTART:20261126T193000");
    expect(part("timed")).toContain("DUE:20261126T213000");
    // folded at 75 octets: the memo is read back by unfolding
    expect(part("timed").replaceAll("\r\n ", "")).toContain(
      "DESCRIPTION:합정 책방\\nhttps://example.com/a\\;b",
    );
    expect(part("open-ended")).toContain("DTSTART:20261126T080500");
    expect(part("open-ended")).not.toContain("DUE");
    expect(part("trip")).toContain("DTSTART;VALUE=DATE:20261126");
    expect(part("trip")).toContain("DUE;VALUE=DATE:20261128");
    expect(part("plain")).toContain("DTSTART;VALUE=DATE:20261126");
    expect(part("plain")).not.toMatch(/DUE|DESCRIPTION|T\d{6}\r\n/);
  });
});

describe("the calendar file of a to-do that hangs on a plan", () => {
  test("schedule.child.12: a to-do names the plan or the day of a repeat it hangs on by RELATED-TO;RELTYPE=PARENT, and a plan that hangs on nothing names none", () => {
    const { calendar, someday } = calendarFiles(
      {
        items: [
          item("event", { category: "anniversary" }),
          item("gift", {
            placement: { kind: "date", on: "2026-11-27" },
            parent: { kind: "item", id: "itm_event" },
          }),
          item("book", {
            placement: { kind: "someday" },
            parent: { kind: "occurrence", seriesId: "ser_club", originalDate: "2026-12-14" },
          }),
        ],
        series: [],
        overrides: [],
      },
      Date.UTC(2026, 10, 26),
    );
    const part = (file: string, id: string) =>
      file.split("BEGIN:VTODO").find((each) => each.includes(`SUMMARY:${id}`)) ?? "";
    expect(part(calendar, "gift")).toContain("RELATED-TO;RELTYPE=PARENT:itm_event@nabom-log");
    // a to-do with no day is in the file of its own; its parent may be in the other, and the UID is the same
    expect(part(someday, "book")).toContain(
      "RELATED-TO;RELTYPE=PARENT:ser_club_2026-12-14@nabom-log",
    );
    expect(part(calendar, "event")).not.toContain("RELATED-TO");
  });
});

describe("the calendar file of a place", () => {
  test("schedule.place.10: a place is LOCATION with its text escaped, its region and outdoor mark are the file's own properties, and a plan with none has none", () => {
    const { calendar } = calendarFiles(
      {
        items: [
          item("book", {
            place: { text: "합정 책방, 2층;별관", region: "11440" },
            outdoor: true,
          }),
          item("cafe", { place: { text: "연남동 카페" } }),
          item("plain", {}),
        ],
        series: [
          {
            id: "ser_club",
            title: "독서 모임",
            category: "appointment",
            rrule: "FREQ=WEEKLY;BYDAY=TH",
            start: "2026-12-03",
            place: { text: "도서관" },
            outdoor: true,
          },
        ],
        overrides: [
          {
            seriesId: "ser_club",
            originalDate: "2026-12-10",
            place: { text: "카페" },
            outdoor: false,
            memo: "이날만",
          },
        ],
      },
      Date.UTC(2026, 10, 26),
    );
    const part = (id: string) =>
      calendar.split("BEGIN:VTODO").find((each) => each.includes(`SUMMARY:${id}`)) ?? "";
    const unfolded = (text: string) => text.replaceAll("\r\n ", "");
    expect(unfolded(part("book"))).toContain("LOCATION:합정 책방\\, 2층\\;별관");
    expect(part("book")).toContain("X-NABOM-REGION:11440");
    expect(part("book")).toContain("X-NABOM-OUTDOOR:TRUE");
    expect(part("cafe")).toContain("LOCATION:연남동 카페");
    expect(part("cafe")).not.toMatch(/X-NABOM-REGION|X-NABOM-OUTDOOR/);
    expect(part("plain")).not.toMatch(/LOCATION|GEO/);
    // a repeat's place is on its stretch and an occurrence of another place is on its own component, which is not outdoors
    const stretch = calendar.split("BEGIN:VTODO").find((each) => each.includes("RRULE:")) ?? "";
    expect(stretch).toContain("LOCATION:도서관");
    expect(stretch).toContain("X-NABOM-OUTDOOR:TRUE");
    const day = calendar.split("BEGIN:VTODO").find((each) => each.includes("RECURRENCE-ID")) ?? "";
    expect(day).toContain("LOCATION:카페");
    expect(day).not.toContain("X-NABOM-OUTDOOR");
  });
});

describe("the calendar file of the time a plan really took", () => {
  test("schedule.actual.09: COMPLETED is the end it really took in UTC and its start is X-NABOM-ACTUAL-START, and a plan with no real time keeps the day at midnight", () => {
    const { calendar } = calendarFiles(
      {
        items: [
          item("late", {
            when: { kind: "timed", start: "19:30", end: "21:30" },
            outcome: "done",
            doneOn: "2026-11-26",
            actual: { start: "19:30", end: "22:10" },
          }),
          item("plain", { outcome: "done", doneOn: "2026-11-26" }),
        ],
        series: [
          {
            id: "ser_club",
            title: "독서 모임",
            category: "appointment",
            rrule: "FREQ=WEEKLY;BYDAY=TH",
            start: "2026-12-03",
            when: { kind: "timed", start: "19:30", end: "21:30" },
          },
        ],
        overrides: [
          {
            seriesId: "ser_club",
            originalDate: "2026-12-03",
            outcome: "done",
            doneOn: "2026-12-03",
            actual: { start: "00:30", end: "21:45" },
          },
        ],
      },
      Date.UTC(2026, 10, 26),
    );
    const part = (id: string) =>
      calendar.split("BEGIN:VTODO").find((each) => each.includes(`SUMMARY:${id}`)) ?? "";
    // the account's zone is Asia/Seoul: 22:10 there is 13:10 UTC, and 19:30 is 10:30
    expect(part("late")).toContain("COMPLETED:20261126T131000Z");
    expect(part("late")).toContain("X-NABOM-ACTUAL-START:20261126T103000Z");
    expect(part("late")).toContain("DTSTART:20261126T193000");
    expect(part("plain")).toContain("COMPLETED:20261126T000000Z");
    expect(part("plain")).not.toContain("X-NABOM-ACTUAL-START");
    // before nine in the morning there is the day before in UTC
    const day = calendar.split("BEGIN:VTODO").find((each) => each.includes("RECURRENCE-ID")) ?? "";
    expect(day).toContain("COMPLETED:20261203T124500Z");
    expect(day).toContain("X-NABOM-ACTUAL-START:20261202T153000Z");
  });
});

describe("the calendar file of a repeat", () => {
  test("schedule.rule.16: each stretch has its rule, an end is an UNTIL, and what was changed for one day is a RECURRENCE-ID", () => {
    const series: SeriesState = {
      id: "ser_club",
      title: "독서 모임",
      category: "appointment",
      rrule: "FREQ=WEEKLY;BYDAY=TH;COUNT=10",
      start: "2026-12-03",
      when: { kind: "timed", start: "19:30" },
      until: "2027-01-31",
      later: [
        {
          from: "2026-12-17",
          title: "독서 모임",
          category: "appointment",
          rrule: "FREQ=WEEKLY;BYDAY=TH",
          when: { kind: "timed", start: "20:00" },
          memo: "합정 책방",
        },
      ],
    };
    const overrides: ReadonlyArray<OverrideState> = [
      { seriesId: "ser_club", originalDate: "2026-12-10", title: "이날만", excluded: false },
      { seriesId: "ser_club", originalDate: "2026-12-24", excluded: true },
    ];
    const { calendar } = calendarFiles(
      { items: [], series: [series], overrides },
      Date.UTC(2026, 11, 1),
    );
    const text = calendar.replaceAll("\r\n ", "");
    // the first stretch ends the day before the next begins: its count of 10 is folded into the last day it makes
    expect(text).toContain("UID:ser_club@nabom-log");
    expect(text).toContain("RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20261210");
    expect(text).toContain("DTSTART:20261203T193000");
    // the stretch that begins on 12/17 is a repeat of its own, ended with the repeat
    expect(text).toContain("UID:ser_club_from_2026-12-17@nabom-log");
    expect(text).toContain("RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20270131");
    expect(text).toContain("DTSTART:20261217T200000");
    expect(text).toContain("DESCRIPTION:합정 책방");
    // one day changed on its own, and one taken out
    expect(text).toContain("RECURRENCE-ID:20261210T193000");
    expect(text).toContain("SUMMARY:이날만");
    expect(text).toContain("EXDATE:20261224T200000");
    expect(text).not.toContain("COUNT=");
  });
});
