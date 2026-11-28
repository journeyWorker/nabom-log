import { describe, expect, test } from "vite-plus/test";
import { groupsOf, rowsOn, countedOn } from "~/entities/plan-item/model/day-rows.ts";
import { datedEntries, summarize } from "~/entities/plan-item/model/entry.ts";
import { linksOf } from "~/entities/plan-item/model/memo.ts";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import { monthNumbersOf } from "~/pages/calendar/model/month-summary.ts";
import { bandsOf, lanesOf } from "~/pages/calendar/model/bands.ts";
import {
  changeOf,
  fieldsOf,
  newFields,
  problemsOf,
  whenOf,
  withTimed,
} from "~/pages/calendar/model/schedule-fields.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { anHourAfter, formatClock, formatClockRange } from "~/shared/lib/clock.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { reasonOf } from "~/shared/outbox/rejections.ts";
import type { RejectedRow } from "~/shared/outbox/db.ts";
import { m } from "~/shared/i18n/index.ts";
import { stretchInput } from "~/entities/plan-item/model/queries.ts";

const row = (operation: string, input: object): OutboxRow => ({
  key: "k",
  owner: "u",
  operation,
  input,
  createdAt: 0,
});

const item = (id: string, on: string, extra: Partial<PlanItem> = {}): PlanItem => ({
  id,
  title: id,
  category: "todo",
  placement: { kind: "date", on },
  outcome: "open",
  ...extra,
});

const context = { today: "2026-11-24", from: "2026-11-01", to: "2026-11-30" };
const snapshot = (...items: ReadonlyArray<PlanItem>): Snapshot => ({
  items,
  occurrences: [],
  series: [],
});

describe("schedule.time-web.03: what a plan shows is what the writes waiting on the device say", () => {
  test("schedule.time-web.03: a plan added with a time and a note is drawn with both, and a time that is all day keeps none", () => {
    const shown = applyPending(
      snapshot(),
      [
        row("plan-items.create", {
          id: "a",
          title: "독서 모임",
          category: "appointment",
          placement: { kind: "date", on: "2026-11-26" },
          when: { kind: "timed", start: "19:30", end: "21:30" },
          memo: "합정 책방",
        }),
        row("plan-items.create", {
          id: "b",
          title: "정리",
          placement: { kind: "date", on: "2026-11-26" },
          when: { kind: "allDay" },
        }),
      ],
      context,
    );
    const [a, b] = datedEntries(shown);
    expect(a).toMatchObject({
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
    });
    expect(b?.when).toBeUndefined();
    expect(b?.memo).toBeUndefined();
  });

  test("schedule.time-web.03: a change of the time, the note and the day is applied in place, with no trace and no new plan", () => {
    const shown = applyPending(
      snapshot(
        item("a", "2026-11-26", { when: { kind: "timed", start: "09:00" }, memo: "옛 메모" }),
      ),
      [
        row("plan-items.update", {
          id: "a",
          placement: { kind: "date", on: "2026-11-27" },
          when: { kind: "timed", start: "19:30", end: "21:30" },
          memo: "",
          today: "2026-11-24",
        }),
      ],
      context,
    );
    expect(shown.items).toHaveLength(1);
    const [only] = datedEntries(shown);
    expect(only).toMatchObject({
      on: "2026-11-27",
      state: "open",
      when: { kind: "timed", start: "19:30", end: "21:30" },
    });
    expect(only?.memo).toBeUndefined();
    expect(only?.movedTo).toBeUndefined();
  });

  test("schedule.time-web.03: a plan over several days put on another day keeps its length, and takes its time off when it is all day", () => {
    const moved = applyPending(
      snapshot(item("a", "2026-11-28", { when: { kind: "span", to: "2026-11-30" } })),
      [
        row("plan-items.update", {
          id: "a",
          placement: { kind: "date", on: "2026-12-02" },
          today: "2026-11-24",
        }),
      ],
      context,
    );
    expect(moved.items[0]?.when).toEqual({ kind: "span", to: "2026-12-04" });
    const flat = applyPending(
      snapshot(item("a", "2026-11-28", { when: { kind: "timed", start: "09:00" } })),
      [row("plan-items.update", { id: "a", when: { kind: "allDay" } })],
      context,
    );
    expect(flat.items[0]?.when).toBeUndefined();
  });

  test("schedule.time-web.03: a postponement carries the time, the note and the length to the new plan", () => {
    const shown = applyPending(
      snapshot(
        item("a", "2026-11-28", { when: { kind: "span", to: "2026-11-30" }, memo: "숙소" }),
        item("t", "2026-11-28", { when: { kind: "timed", start: "10:00" } }),
      ),
      [
        row("plan-items.move", { id: "a", newId: "a2", to: { kind: "date", on: "2026-12-05" } }),
        row("plan-items.move", { id: "t", newId: "t2", to: { kind: "date", on: "2026-12-05" } }),
      ],
      context,
    );
    expect(shown.items.find((each) => each.id === "a2")).toMatchObject({
      when: { kind: "span", to: "2026-12-07" },
      memo: "숙소",
    });
    expect(shown.items.find((each) => each.id === "t2")?.when).toEqual({
      kind: "timed",
      start: "10:00",
    });
  });
});

describe("schedule.time-web.04: a time is read as a person writes it", () => {
  test("schedule.time-web.04: 오전 9:00, 오후 7:30 – 9:30, and the end keeps its 오전·오후 only when it is not the start's", () => {
    expect(formatClock("09:00")).toBe("오전 9:00");
    expect(formatClock("00:05")).toBe("오전 12:05");
    expect(formatClock("12:00")).toBe("오후 12:00");
    expect(formatClockRange("19:30", "21:30")).toBe("오후 7:30 – 9:30");
    expect(formatClockRange("11:00", "13:00")).toBe("오전 11:00 – 오후 1:00");
    expect(formatClockRange("19:30")).toBe("오후 7:30");
  });

  test("schedule.time-web.04: an end that was just turned on is an hour after the start, and never past midnight", () => {
    expect(anHourAfter("19:30")).toBe("20:30");
    expect(anHourAfter("23:30")).toBe("23:55");
  });

  test("schedule.time-web.04: the day's rows: no time first, the timed by their start, one head for one time", () => {
    const shown = applyPending(
      snapshot(
        item("late", "2026-11-26", { when: { kind: "timed", start: "19:30", end: "21:30" } }),
        item("plain-1", "2026-11-26"),
        item("early", "2026-11-26", { when: { kind: "timed", start: "09:00" } }),
        item("same", "2026-11-26", { when: { kind: "timed", start: "19:30", end: "21:30" } }),
        item("plain-2", "2026-11-26"),
      ),
      [],
      context,
    );
    const groups = groupsOf(datedEntries(shown));
    expect(groups.map((group) => [group.head, group.rows.map((each) => each.key)])).toEqual([
      [undefined, ["plain-1", "plain-2"]],
      ["오전 9:00", ["early"]],
      ["오후 7:30 – 9:30", ["late", "same"]],
    ]);
  });
});

describe("schedule.time-web.05: the fields of the page and what the rule would refuse", () => {
  test("schedule.time-web.05: an end that is not after the start, and a last day that is not after the first, are problems; an empty end is none", () => {
    const base = withTimed(newFields("2026-11-26"), true);
    expect(problemsOf({ ...base, title: "a", start: "19:30", end: "" })).toEqual({
      end: false,
      endOn: false,
      title: false,
    });
    expect(problemsOf({ ...base, title: "a", start: "19:30", end: "19:30" }).end).toBe(true);
    expect(problemsOf({ ...base, title: "a", start: "19:30", end: "18:00" }).end).toBe(true);
    const days = { ...newFields("2026-11-28"), title: "a" };
    expect(problemsOf({ ...days, endOn: "2026-11-28" }).endOn).toBe(true);
    expect(problemsOf({ ...days, endOn: "2026-11-27" }).endOn).toBe(true);
    expect(problemsOf({ ...days, endOn: "2026-11-30" }).endOn).toBe(false);
    expect(problemsOf({ ...days, title: "   " }).title).toBe(true);
  });

  test("schedule.time-web.05: the fields say a time, several days or all day, and a change says only what was changed", () => {
    expect(whenOf(withTimed({ ...newFields("2026-11-26"), end: "" }, true))).toEqual({
      kind: "timed",
      start: "09:00",
    });
    expect(whenOf({ ...newFields("2026-11-28"), endOn: "2026-11-30" })).toEqual({
      kind: "span",
      to: "2026-11-30",
    });
    expect(whenOf(newFields("2026-11-28"))).toEqual({ kind: "allDay" });
    const entry = datedEntries(
      snapshot(item("a", "2026-11-26", { when: { kind: "timed", start: "09:00" }, memo: "m" })),
    )[0];
    if (entry === undefined) throw new Error("no entry");
    const first = fieldsOf(entry);
    expect(changeOf(first, first)).toEqual({});
    expect(changeOf({ ...first, title: " 새 ", memo: "" }, first)).toEqual({
      title: "새",
      memo: "",
    });
    expect(changeOf({ ...first, timed: false, start: "", end: "" }, first)).toEqual({
      when: { kind: "allDay" },
    });
  });
});

describe("schedule.time-web.07: several days are one plan, counted on its last day", () => {
  const span = item("trip", "2026-11-28", { when: { kind: "span", to: "2026-11-30" } });

  test("schedule.time-web.07: a day between the first and the last has the row and does not count it; the last day counts it once", () => {
    const entries = datedEntries(snapshot(span));
    for (const day of ["2026-11-28", "2026-11-29", "2026-11-30"])
      expect(rowsOn(entries, day)).toHaveLength(1);
    expect(rowsOn(entries, "2026-11-27")).toHaveLength(0);
    expect(rowsOn(entries, "2026-12-01")).toHaveLength(0);
    expect(summarize(countedOn(rowsOn(entries, "2026-11-29"), "2026-11-29"), []).total).toBe(0);
    expect(summarize(countedOn(rowsOn(entries, "2026-11-30"), "2026-11-30"), []).total).toBe(1);
  });

  test("schedule.time-web.07: the bands are one line over the days, overlapping ones in two lanes, and a trace of a postponement has none", () => {
    const entries = datedEntries(
      snapshot(
        span,
        item("other", "2026-11-29", { when: { kind: "span", to: "2026-12-01" } }),
        item("later", "2026-12-03", { when: { kind: "span", to: "2026-12-05" } }),
        item("gone", "2026-11-10", {
          when: { kind: "span", to: "2026-11-12" },
          movedTo: { kind: "someday" },
        }),
      ),
    );
    const bands = bandsOf(entries);
    expect(bands.map((band) => [band.key, band.from, band.to, band.lane])).toEqual([
      ["trip", "2026-11-28", "2026-11-30", 0],
      ["other", "2026-11-29", "2026-12-01", 1],
      ["later", "2026-12-03", "2026-12-05", 0],
    ]);
    expect(lanesOf(bands)).toBe(2);
    expect(lanesOf([])).toBe(0);
  });

  test("schedule.time-web.07: the month counts a plan over several days in the month of its last day, as the server does, and early when done before it", () => {
    const entries = snapshot(
      span,
      item("cross", "2026-11-29", { when: { kind: "span", to: "2026-12-02" } }),
    );
    const november = monthNumbersOf(entries, [], "2026-11", "2026-12-10");
    const december = monthNumbersOf(entries, [], "2026-12", "2026-12-10");
    expect([november.planned, december.planned]).toEqual([1, 1]);
    const early = applyPending(
      entries,
      [row("plan-items.complete", { id: "trip", today: "2026-11-28" })],
      context,
    );
    expect(early.items.find((each) => each.id === "trip")).toMatchObject({
      outcome: "done",
      doneOn: "2026-11-28",
      early: true,
    });
  });

  test("schedule.time-web.07: a month is read with the plans that reach into it: on before its end and ending after its start", () => {
    expect(stretchInput("2026-11-01", "2026-11-30").where).toEqual({
      $or: [
        { on: { $lte: "2026-11-30" }, endOn: { $gte: "2026-11-01" } },
        { doneOn: { $gte: "2026-11-01", $lte: "2026-11-30" } },
      ],
    });
  });
});

describe("schedule.time-web.09: the addresses of a memo", () => {
  test("schedule.time-web.09: http and https addresses are links, their sentence's punctuation is not, and each is one", () => {
    expect(
      linksOf(
        "합정 책방 https://example.com/a. 지도: http://map.example.com/p?x=1&y=2), 다시 https://example.com/a",
      ),
    ).toEqual(["https://example.com/a", "http://map.example.com/p?x=1&y=2"]);
  });

  test("schedule.time-web.09: a text that is not an http(s) address is not a link", () => {
    expect(
      linksOf(
        "www.example.com example.com javascript:alert(1) ftp://host/x mailto:a@b.c data:text/html,x",
      ),
    ).toEqual([]);
    expect(linksOf("https:// https:///x")).toEqual([]);
    expect(linksOf("")).toEqual([]);
  });
});

describe("schedule.time-web.14: what the server refused of the new fields is said where it was pressed", () => {
  const refused = (code: string, extra: Partial<RejectedRow>): RejectedRow => ({
    id: 1,
    owner: "u",
    operation: "plan-items.update",
    input: { id: "a" },
    code,
    message: "m",
    createdAt: 0,
    ...extra,
  });

  test("schedule.time-web.14: date-locked is the sentence of the locked date, an end before the start and a last day before the first are theirs", () => {
    expect(reasonOf(refused("PLAN_ITEM_CONFLICT", { reason: "date-locked" }))).toBe(
      m.day_date_locked(),
    );
    expect(reasonOf(refused("INPUT_INVALID", { field: "/when/end" }))).toBe(
      m.day_end_before_start(),
    );
    expect(reasonOf(refused("INPUT_INVALID", { field: "/when/to" }))).toBe(
      m.day_end_date_before_start(),
    );
    expect(reasonOf(refused("INPUT_INVALID", { field: "/memo" }))).toBe(m.errors_invalid());
  });
});
