/**
 * A plan on one day made the first of a repeat (`plan-items.repeat`, brief day-timeline D57), drawn before the server has the
 * write, and the sentences of its refusals. The write is made twice, by the mock server with the server's own rule
 * (`repeat-item`) and by the overlay over the rows the screen had before, and the two are then the same plans.
 */
import { monthlyRrule } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { Failed } from "../mocks/schedule.ts";
import { resetState } from "../mocks/store.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays } from "~/shared/lib/dates.ts";
import type { RejectedRow } from "~/shared/outbox/db.ts";
import { fullReasonOf, reasonOf } from "~/shared/outbox/rejections.ts";
import { kindKeyOf } from "~/shared/outbox/records.ts";
import {
  answer,
  both,
  context,
  create,
  itemsOf,
  later,
  plan,
  row,
  someday,
  today,
  tomorrow,
  type Write,
} from "./support/schedule-v3.ts";

const repeat = (id: string, on: string, seriesId = "s1"): Write => [
  "plan-items.repeat",
  { id, seriesId, rrule: monthlyRrule(Number(on.slice(8))) },
];

const occurrencesOfSeries = <T extends { seriesId: string; originalDate: string }>(
  list: ReadonlyArray<T>,
  seriesId: string,
) =>
  list
    .filter((each) => each.seriesId === seriesId)
    .toSorted((a, b) => a.originalDate.localeCompare(b.originalDate));

describe("schedule.repeat-web.01: a plan becomes the first of a repeat before the server has it", () => {
  test("schedule.repeat-web.01: an open plan at a time, with its note and place, is gone and its words are the days of the repeat, the same as the server makes them", () => {
    const { shown, server, serverOccurrences } = both(
      [
        plan("p1", "독서 모임", {
          when: { kind: "timed", start: "19:30", end: "21:30" },
          memo: "합정 책방",
          place: { text: "합정 책방" },
          outdoor: true,
        }),
        create("p2", "남는 일"),
      ],
      [repeat("p1", later)],
    );
    expect(server.some((each) => each.id === "p1")).toBe(false);
    expect(shown.items).toEqual(server);
    expect(shown.items.map((each) => each.id)).toEqual(["p2"]);
    const days = occurrencesOfSeries(shown.occurrences, "s1");
    expect(days.length).toBeGreaterThan(0);
    expect(days[0]).toMatchObject({
      originalDate: later,
      title: "독서 모임",
      when: { kind: "timed", start: "19:30", end: "21:30" },
      memo: "합정 책방",
      place: { text: "합정 책방" },
      outdoor: true,
      outcome: "open",
    });
    expect(days).toEqual(occurrencesOfSeries(serverOccurrences, "s1"));
  });

  test("schedule.repeat-web.01: an all-day plan has all-day days, and a plan that was done stays done on its own day", () => {
    const { shown, serverOccurrences } = both(
      [
        create("p1", "청소", { placement: { kind: "date", on: today } }),
        ["plan-items.complete", { id: "p1", today }],
      ],
      [repeat("p1", today)],
    );
    const days = occurrencesOfSeries(shown.occurrences, "s1");
    expect(days[0]).toMatchObject({ originalDate: today, outcome: "done", doneOn: today });
    expect(days.slice(1).every((each) => each.outcome === "open")).toBe(true);
    expect(days).toEqual(occurrencesOfSeries(serverOccurrences, "s1"));
  });

  test("schedule.repeat-web.01: a plan done early stays done early on its day", () => {
    const { shown, serverOccurrences } = both(
      [create("p1", "미리", { placement: { kind: "date", on: later } })],
      [["plan-items.complete", { id: "p1", today }], repeat("p1", later)],
    );
    const days = occurrencesOfSeries(shown.occurrences, "s1");
    expect(days[0]).toMatchObject({
      originalDate: later,
      outcome: "done",
      doneOn: today,
      early: true,
    });
    expect(days).toEqual(occurrencesOfSeries(serverOccurrences, "s1"));
  });
});

describe("schedule.repeat-web.02: the to-dos that hung on the plan are let go", () => {
  test("schedule.repeat-web.02: they stay where they are, with no parent, the same as the server leaves them", () => {
    const { shown, server } = both(
      [
        plan("p1", "이사", {}),
        create("t1", "박스 사기", { parent: { kind: "item", id: "p1" } }),
        create("t2", "짐 싸기", { parent: { kind: "item", id: "p1" } }),
      ],
      [repeat("p1", later)],
    );
    expect(shown.items).toEqual(server);
    expect(shown.items.map((each) => each.id)).toEqual(["t1", "t2"]);
    expect(shown.items.every((each) => each.parent === undefined)).toBe(true);
  });
});

describe("schedule.repeat-web.03: a plan that cannot be a repeat is refused, and the screen shows nothing of it", () => {
  const refused = (state: ReturnType<typeof resetState>, write: Write): void =>
    expect(() => answer(state, write)).toThrow(Failed);

  test("schedule.repeat-web.03: a postponed plan, the plan it moved to, a plan over several days, a plan on the list of 언젠가 and a repeat that is already written are refused, and the overlay leaves the rows as they were", () => {
    const state = resetState(today, true);
    answer(state, plan("p1", "옮긴 일"));
    answer(state, [
      "plan-items.move",
      { id: "p1", newId: "p2", to: { kind: "date", on: tomorrow }, today },
    ]);
    answer(state, plan("p3", "여러 날", { when: { kind: "span", to: addDays(later, 2) } }));
    answer(state, someday("p4", "언젠가"));
    answer(state, plan("p5", "평범한 일"));
    answer(state, repeat("p5", later, "s5"));
    answer(state, plan("p6", "또 하나"));
    const writes: ReadonlyArray<Write> = [
      repeat("p1", later),
      repeat("p2", tomorrow),
      repeat("p3", later),
      repeat("p4", later),
      repeat("p6", later, "s5"),
    ];
    for (const write of writes) refused(state, write);
    const before = itemsOf(state);
    // the screen read the repeat that is written, so the overlay knows it is
    const written = (answer(state, ["plan-series.list", {}]) as { items: Snapshot["series"] })
      .items;
    expect(written.map((each) => each.id)).toEqual(["s5"]);
    const shown = applyPending(
      { items: before, occurrences: [], series: written },
      writes.map(row),
      context,
    );
    expect(shown.items).toEqual(before);
    expect(shown.series).toEqual(written);
  });

  const refusedRow = (
    code: string,
    reason: string | undefined,
    field: string | undefined,
  ): RejectedRow =>
    ({
      id: 1,
      owner: "u",
      operation: "plan-items.repeat",
      input: { id: "p1", seriesId: "s1", rrule: "FREQ=MONTHLY;BYMONTHDAY=3" },
      code,
      ...(reason === undefined ? {} : { reason }),
      ...(field === undefined ? {} : { field }),
      refusedAt: 0,
    }) as unknown as RejectedRow;

  test("schedule.repeat-web.03: the refusals say it in the words of a repeat: a postponed plan and a plan over several days each have a sentence, and the write is named", () => {
    expect(reasonOf(refusedRow("PLAN_ITEM_CONFLICT", "moved", undefined))).toBe(
      m.errors_repeat_moved(),
    );
    expect(reasonOf(refusedRow("INPUT_INVALID", undefined, "/id"))).toBe(m.errors_repeat_span());
    expect(fullReasonOf(refusedRow("PLAN_ITEM_CONFLICT", "moved", undefined))).toBe(
      m.errors_repeat_moved(),
    );
    // a repeat already written and a plan that is gone have the words every refusal of the schedule has
    expect(reasonOf(refusedRow("PLAN_SERIES_CONFLICT", undefined, undefined))).toBe(
      m.errors_series_conflict(),
    );
    expect(reasonOf(refusedRow("PLAN_ITEM_NOT_FOUND", undefined, undefined))).toBe(m.errors_gone());
    expect(kindKeyOf("plan-items.repeat")()).toBe(m.rejected_kind_repeat());
    // a postponement's words are another write's: the move that was refused as `moved` keeps its own sentence
    expect(
      reasonOf({
        ...refusedRow("PLAN_ITEM_CONFLICT", "moved", undefined),
        operation: "plan-items.move",
      }),
    ).toBe(m.errors_conflict_moved());
  });
});
