/**
 * A place, the outdoor mark and the time a plan really took, drawn before the server has the write (briefs plan-place and
 * actual-time), and the sentences of the refusals of the new writes. The write is made twice, by the mock server with the
 * server's own rules and by the overlay over the rows the screen had before, and the two are then the same plans.
 */
import { monthlyRrule } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { Failed } from "../mocks/schedule.ts";
import { resetState } from "../mocks/store.ts";
import { datedEntries } from "~/entities/plan-item/model/entry.ts";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { addDays } from "~/shared/lib/dates.ts";
import type { RejectedRow } from "~/shared/outbox/db.ts";
import { reasonOf } from "~/shared/outbox/rejections.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  answer,
  both,
  context,
  create,
  itemsOf,
  later,
  plan,
  row,
  today,
  type Write,
} from "./support/schedule-v3.ts";

describe("schedule.place-web.01: a place and the outdoor mark before the server has them", () => {
  test("schedule.place-web.01: written with a plan, trimmed, the region kept, and an empty place is none", () => {
    const { shown, server } = both(
      [],
      [
        plan("p1", "한강 산책", {
          place: { text: "  뚝섬 한강공원 ", region: "11200" },
          outdoor: true,
        }),
        plan("p2", "집에서", { place: { text: "   " }, outdoor: false }),
      ],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "p1")).toMatchObject({
      place: { text: "뚝섬 한강공원", region: "11200" },
      outdoor: true,
    });
    expect(server.find((each) => each.id === "p2")?.place).toBeUndefined();
    expect(datedEntries(shown).find((each) => each.title === "한강 산책")).toMatchObject({
      place: { text: "뚝섬 한강공원", region: "11200" },
      outdoor: true,
    });
  });

  test("schedule.place-web.01: changed, the place is replaced whole, taken off by a text of no characters, and the mark by false", () => {
    const { shown, server } = both(
      [
        plan("p1", "한강 산책", { place: { text: "뚝섬", region: "11200" }, outdoor: true }),
        plan("p2", "회의", { place: { text: "회의실" }, outdoor: true }),
        plan("p3", "독서", { place: { text: "도서관", region: "11200" } }),
      ],
      [
        ["plan-items.update", { id: "p1", place: { text: "반포", region: "11650" } }],
        ["plan-items.update", { id: "p2", place: { text: "" }, outdoor: false }],
        ["plan-items.update", { id: "p3", outdoor: true }],
      ],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "p1")?.place).toEqual({
      text: "반포",
      region: "11650",
    });
    expect(server.find((each) => each.id === "p2")?.place).toBeUndefined();
    expect(server.find((each) => each.id === "p2")?.outdoor).toBeUndefined();
    expect(server.find((each) => each.id === "p3")).toMatchObject({
      place: { text: "도서관", region: "11200" },
      outdoor: true,
    });
  });
});

describe("schedule.place-web.02: a repeat has a place and each of its days has it", () => {
  test("schedule.place-web.02: the days the overlay makes from a repeat written on the device carry its place and its mark", () => {
    const start = addDays(today, 2);
    const write: Write = [
      "plan-series.create",
      {
        id: "s1",
        title: "러닝",
        category: "appointment",
        rrule: monthlyRrule(Number(start.slice(8))),
        start,
        place: { text: "올림픽공원" },
        outdoor: true,
      },
    ];
    const { shown, serverOccurrences } = both([], [write]);
    const first = shown.occurrences.find(
      (each) => each.seriesId === "s1" && each.originalDate === start,
    );
    const serverFirst = serverOccurrences.find(
      (each) => each.seriesId === "s1" && each.originalDate === start,
    );
    expect(first).toMatchObject({ place: { text: "올림픽공원" }, outdoor: true });
    expect(first).toEqual(serverFirst);
  });

  test("schedule.place-web.02: a postponed plan, and a postponed day of a repeat, keep their place and their mark", () => {
    const start = addDays(today, 2);
    const { shown, server } = both(
      [
        plan("p1", "산책", { place: { text: "공원" }, outdoor: true }),
        [
          "plan-series.create",
          {
            id: "s1",
            title: "러닝",
            category: "appointment",
            rrule: monthlyRrule(Number(start.slice(8))),
            start,
            place: { text: "트랙" },
            outdoor: true,
          },
        ],
      ],
      [
        [
          "plan-items.move",
          { id: "p1", newId: "p2", to: { kind: "date", on: addDays(later, 2) }, today },
        ],
        [
          "occurrences.move",
          {
            seriesId: "s1",
            date: start,
            newId: "p3",
            to: { kind: "date", on: addDays(start, 2) },
            today,
          },
        ],
      ],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "p2")).toMatchObject({
      place: { text: "공원" },
      outdoor: true,
    });
    expect(server.find((each) => each.id === "p3")).toMatchObject({
      place: { text: "트랙" },
      outdoor: true,
      chainRoot: `s1/${start}`,
    });
  });
});

describe("schedule.actual-web.01: the time a plan really took", () => {
  const timed = (end?: string) => ({
    when: { kind: "timed", start: "19:30", ...(end === undefined ? {} : { end }) },
    placement: { kind: "date", on: today },
  });

  test("schedule.actual-web.01: done, a plan at a time with an end has the time it was planned at beside it, and writing it gives the time it took", () => {
    const { shown, server } = both(
      [create("p1", "독서 모임", timed("21:30")), create("p2", "산책", timed())],
      [
        ["plan-items.complete", { id: "p1", today }],
        ["plan-items.complete", { id: "p2", today }],
        ["plan-items.record-time", { id: "p1", start: "19:40", end: "22:10" }],
      ],
    );
    expect(shown.items).toEqual(server);
    const one = server.find((each) => each.id === "p1");
    expect(one?.actual).toEqual({ start: "19:40", end: "22:10" });
    // what was planned is not changed
    expect(one?.when).toEqual({ kind: "timed", start: "19:30", end: "21:30" });
    // a plan with no end has no time it took until one is written
    expect(server.find((each) => each.id === "p2")?.actual).toBeUndefined();
    expect(datedEntries(shown).find((each) => each.title === "독서 모임")?.actual).toEqual({
      start: "19:40",
      end: "22:10",
    });
  });

  test("schedule.actual-web.01: a plan with no end gets one written, and the day of a repeat has its own", () => {
    const start = today;
    const { shown, server, serverOccurrences } = both(
      [
        create("p2", "산책", timed()),
        [
          "plan-series.create",
          {
            id: "s1",
            title: "러닝",
            category: "appointment",
            rrule: monthlyRrule(Number(start.slice(8))),
            start,
            when: { kind: "timed", start: "07:00", end: "08:00" },
          },
        ],
      ],
      [
        ["plan-items.complete", { id: "p2", today }],
        ["plan-items.record-time", { id: "p2", start: "19:30", end: "20:15" }],
        ["occurrences.complete", { seriesId: "s1", date: start, today }],
        ["occurrences.record-time", { seriesId: "s1", date: start, start: "07:10", end: "08:20" }],
      ],
    );
    expect(shown.items).toEqual(server);
    expect(
      shown.occurrences.find((each) => each.seriesId === "s1" && each.originalDate === start),
    ).toEqual(
      serverOccurrences.find((each) => each.seriesId === "s1" && each.originalDate === start),
    );
  });
});

describe("schedule.actual-web.02: the time a plan really took goes when the check does", () => {
  test("schedule.actual-web.02: unchecked, a plan has only the time it was planned at again", () => {
    const { shown, server } = both(
      [
        create("p1", "독서 모임", {
          when: { kind: "timed", start: "19:30", end: "21:30" },
          placement: { kind: "date", on: today },
        }),
      ],
      [
        ["plan-items.complete", { id: "p1", today }],
        ["plan-items.record-time", { id: "p1", start: "19:40", end: "22:10" }],
        ["plan-items.reopen", { id: "p1" }],
      ],
    );
    expect(shown.items).toEqual(server);
    expect(server[0]?.actual).toBeUndefined();
    expect(server[0]?.outcome).toBe("open");
  });
});

describe("schedule.actual-web.03: a time that cannot be written is not drawn, and says why when it is refused", () => {
  const refused = (field: string): RejectedRow =>
    ({
      id: 1,
      owner: "u",
      operation: "plan-items.record-time",
      input: {},
      code: "INPUT_INVALID",
      field,
      refusedAt: 0,
    }) as unknown as RejectedRow;

  test("schedule.actual-web.03: a plan that is not done, an all-day plan and an end that is not after the start leave the plan as it is", () => {
    const base = create("p1", "독서 모임", {
      when: { kind: "timed", start: "19:30", end: "21:30" },
      placement: { kind: "date", on: today },
    });
    const allDay = create("p2", "정리", { placement: { kind: "date", on: today } });
    const state = resetState(today, true);
    answer(state, base);
    answer(state, allDay);
    answer(state, ["plan-items.complete", { id: "p2", today }]);
    const rejections = [
      ["plan-items.record-time", { id: "p1", start: "19:40", end: "22:10" }],
      ["plan-items.record-time", { id: "p2", start: "19:40", end: "22:10" }],
    ] as const;
    for (const write of rejections) expect(() => answer(state, write)).toThrow(Failed);
    const before = itemsOf(state);
    const shown = applyPending(
      { items: before, occurrences: [], series: [] },
      rejections.map((write, at) => row(write, at)),
      context,
    );
    expect(shown.items).toEqual(before);

    answer(state, ["plan-items.complete", { id: "p1", today }]);
    const done = itemsOf(state);
    expect(() =>
      answer(state, ["plan-items.record-time", { id: "p1", start: "21:00", end: "20:00" }]),
    ).toThrow(Failed);
    expect(
      applyPending(
        { items: done, occurrences: [], series: [] },
        [row(["plan-items.record-time", { id: "p1", start: "21:00", end: "20:00" }], 0)],
        context,
      ).items,
    ).toEqual(done);
  });

  test("schedule.actual-web.03: the refused write says it in the words of the place: the end after the start, and the plan that cannot have one", () => {
    expect(reasonOf(refused("/end"))).toBe(m.errors_invalid_end());
    expect(reasonOf(refused("/id"))).toBe(m.errors_record_time());
  });
});

describe("schedule.todo-web.05: the other refusals of the new writes", () => {
  const refused = (operation: string, field: string): RejectedRow =>
    ({
      id: 1,
      owner: "u",
      operation,
      input: {},
      code: "INPUT_INVALID",
      field,
      refusedAt: 0,
    }) as unknown as RejectedRow;

  test("schedule.todo-web.05: a kind that cannot be, a time on a plan with no day and a write the device made without its id each have a sentence of their own", () => {
    expect(reasonOf(refused("plan-items.update", "/category"))).toBe(m.errors_category());
    expect(reasonOf(refused("plan-items.move", "/when"))).toBe(m.errors_someday_when());
    expect(reasonOf(refused("plan-items.complete", "/newId"))).toBe(m.errors_not_saved());
    const sentences = [
      m.errors_category(),
      m.errors_someday_when(),
      m.errors_not_saved(),
      m.errors_parent(),
      m.errors_record_time(),
    ];
    expect(new Set(sentences).size).toBe(sentences.length);
    for (const sentence of sentences) {
      expect(sentence).not.toMatch(/서버|기기|동기화|!/);
    }
  });
});

describe("schedule.place-web.03: a place the server refuses", () => {
  const refused = (field: string): RejectedRow =>
    ({
      id: 1,
      owner: "u",
      operation: "plan-items.create",
      input: {},
      code: "INPUT_INVALID",
      field,
      refusedAt: 0,
    }) as unknown as RejectedRow;

  test("schedule.place-web.03: text that is too long, or a region that is not in the table, says what to do in a sentence of its own", () => {
    expect(reasonOf(refused("/place/text"))).toBe(m.errors_place());
    expect(reasonOf(refused("/place/region"))).toBe(m.errors_place());
    expect(m.errors_place()).not.toBe(m.errors_not_saved());
    expect(m.errors_place()).not.toMatch(/서버|기기|동기화|!/);
  });
});
