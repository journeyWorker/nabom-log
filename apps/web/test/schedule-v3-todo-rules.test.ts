/**
 * The to-dos with no day and the ones that hang on a plan, drawn before the server has the write (briefs todo-tab and
 * plan-todos). Each test makes the write twice: the mock server runs it with the server's own rules (`@nabom/domain`),
 * and the overlay draws it over the rows the screen had before; the two are then the same plans, field by field.
 */
import { monthlyRrule } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { Failed } from "../mocks/schedule.ts";
import { resetState } from "../mocks/store.ts";
import {
  childKeyOf,
  childrenInput,
  childrenOf,
  childrenQueryKey,
  childrenScopeOf,
  occurrenceKeyOf,
} from "~/entities/plan-item/model/children.ts";
import { countedOn, rowsOn } from "~/entities/plan-item/model/day-rows.ts";
import {
  bonusOn,
  datedEntries,
  somedayEntries,
  summarize,
} from "~/entities/plan-item/model/entry.ts";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { WAITING_INPUT } from "~/entities/plan-item/model/queries.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { addDays } from "~/shared/lib/dates.ts";
import type { RejectedRow } from "~/shared/outbox/db.ts";
import { reasonOf } from "~/shared/outbox/rejections.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  answer,
  both,
  context,
  create,
  event,
  itemsOf,
  later,
  outcomeOf,
  plan,
  row,
  someday,
  today,
  tomorrow,
  type Write,
} from "./support/schedule-v3.ts";

describe("schedule.todo-web.01: a to-do with no day, checked, is on today as a bonus before the server has it", () => {
  test("schedule.todo-web.01: the plan that is made for it is the plan the server makes, and the to-do keeps its trace", () => {
    const writes: ReadonlyArray<Write> = [
      ["plan-items.complete", { id: "t1", newId: "t1b", today }],
    ];
    const { shown, server } = both([someday("t1", "빨래", { memo: "수건도" })], writes);
    expect(shown.items).toEqual(server);
    const made = server.find((each) => each.id === "t1b");
    expect(made).toMatchObject({
      placement: { kind: "date", on: today },
      outcome: "done",
      doneOn: today,
      early: true,
      movedFrom: { id: "t1" },
      chainRoot: "t1",
    });
    expect(server.find((each) => each.id === "t1")?.movedTo).toEqual({ kind: "date", on: today });
  });

  test("schedule.todo-web.01: on today's page, where the to-do was never read, the plan is drawn from what the screen knew when it was pressed", () => {
    const { before, server } = both([someday("t1", "빨래")], []);
    const known = before.items.find((each) => each.id === "t1");
    const state = resetState(today, true);
    answer(state, someday("t1", "빨래"));
    answer(state, ["plan-items.complete", { id: "t1", newId: "t1b", today }]);
    const stretch = applyPending(
      { items: [], occurrences: [], series: [] },
      [row(["plan-items.complete", { id: "t1", newId: "t1b", today, seen: known }], 0)],
      context,
    );
    expect(stretch.items.find((each) => each.id === "t1b")).toEqual(
      itemsOf(state).find((each) => each.id === "t1b"),
    );
    expect(server).toHaveLength(1);
  });

  test("schedule.todo-web.01: what hung on the to-do goes with it to today", () => {
    const { shown, server } = both(
      [event("e1", "생일"), someday("t1", "선물 고르기", { parent: { kind: "item", id: "e1" } })],
      [["plan-items.complete", { id: "t1", newId: "t1b", today }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "t1b")?.parent).toEqual({ kind: "item", id: "e1" });
  });
});

describe("schedule.todo-web.02: giving a checked to-do back", () => {
  test("schedule.todo-web.02: undone at once, the plan made for it is gone and the to-do is on the list again, as the server has it", () => {
    const { shown, server } = both(
      [someday("t1", "빨래")],
      [
        ["plan-items.complete", { id: "t1", newId: "t1b", today }],
        ["plan-items.revert-move", { id: "t1", correction: true }],
      ],
    );
    expect(shown.items).toEqual(server);
    expect(server.map((each) => each.id)).toEqual(["t1"]);
    expect(server[0]?.movedTo).toBeUndefined();
    expect(somedayEntries(shown).map((each) => each.id)).toEqual(["t1"]);
  });
});

describe("schedule.todo-web.03: the day's numbers do not hold a to-do that was checked into it", () => {
  test("schedule.todo-web.03: it is a bonus on its day and not in the plan: the day's total and done leave it out", () => {
    const { shown } = both(
      [someday("t1", "빨래"), create("p1", "산책", { placement: { kind: "date", on: today } })],
      [["plan-items.complete", { id: "t1", newId: "t1b", today }]],
    );
    const entries = datedEntries(shown);
    const summary = summarize(countedOn(rowsOn(entries, today), today), bonusOn(entries, today));
    expect(summary).toEqual({ total: 1, done: 0, postponed: 0, bonus: 1 });
    // the row is on the day's page all the same
    expect(
      rowsOn(entries, today)
        .map((each) => each.title)
        .toSorted(),
    ).toEqual(["빨래", "산책"]);
  });

  test("schedule.todo-web.03: a plan done before its day is still a bonus on the day it was done, and in its own day's plan", () => {
    const { shown } = both(
      [create("p2", "책 반납", { placement: { kind: "date", on: later } })],
      [["plan-items.complete", { id: "p2", today }]],
    );
    const entries = datedEntries(shown);
    expect(bonusOn(entries, today).map((each) => each.title)).toEqual(["책 반납"]);
    expect(summarize(countedOn(rowsOn(entries, later), later), [])).toMatchObject({
      total: 1,
      done: 1,
    });
  });
});

describe("schedule.todo-web.04: the list of to-dos with no day holds only the ones that hang on nothing", () => {
  test("schedule.todo-web.04: the question asks for no parent, and a to-do hung on a plan leaves the list", () => {
    expect(JSON.stringify(WAITING_INPUT.where)).toContain('"parent":{"$exists":false}');
    const state = resetState(today, true);
    answer(state, event("e1", "생일"));
    answer(state, someday("t1", "혼자"));
    answer(state, someday("t2", "딸림", { parent: { kind: "item", id: "e1" } }));
    const asked = answer(state, ["plan-items.list", { where: WAITING_INPUT.where }]) as {
      items: ReadonlyArray<PlanItem>;
    };
    expect(asked.items.map((each) => each.id)).toEqual(["t1"]);
    // and the screen's own view of a to-do hung while the write waits agrees
    const { shown } = both(
      [event("e1", "생일"), someday("t1", "혼자")],
      [["plan-items.attach", { id: "t1", parent: { kind: "item", id: "e1" } }]],
    );
    expect(somedayEntries(shown)).toEqual([]);
  });
});

describe("schedule.child-web.01: a to-do hung on a plan, or let go of it, before the server has it", () => {
  test("schedule.child-web.01: naming any plan of a postponed chain keeps the first of it, as the server does", () => {
    const { shown, server } = both(
      [
        plan("p1", "치과"),
        [
          "plan-items.move",
          { id: "p1", newId: "p2", to: { kind: "date", on: addDays(later, 2) }, today },
        ],
        someday("t1", "서류 챙기기"),
      ],
      [["plan-items.attach", { id: "t1", parent: { kind: "item", id: "p2" } }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "t1")?.parent).toEqual({ kind: "item", id: "p1" });
  });

  test("schedule.child-web.01: a to-do is let go, and stays where it is", () => {
    const { shown, server } = both(
      [event("e1", "생일"), someday("t1", "선물", { parent: { kind: "item", id: "e1" } })],
      [["plan-items.detach", { id: "t1" }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "t1")).toMatchObject({
      placement: { kind: "someday" },
    });
    expect(server.find((each) => each.id === "t1")?.parent).toBeUndefined();
  });

  test("schedule.child-web.01: hung on another plan it is moved to that one", () => {
    const { shown, server } = both(
      [
        event("e1", "생일"),
        event("e2", "기념일", addDays(later, 4)),
        someday("t1", "선물", { parent: { kind: "item", id: "e1" } }),
      ],
      [["plan-items.attach", { id: "t1", parent: { kind: "item", id: "e2" } }]],
    );
    expect(shown.items).toEqual(server);
    expect(childrenOf(shown, "e2").map((each) => each.id)).toEqual(["t1"]);
    expect(childrenOf(shown, "e1")).toEqual([]);
  });
});

describe("schedule.child-web.02: a to-do written with the plan it hangs on", () => {
  test("schedule.child-web.02: on the list of no day and on a day, hung on a plan and on a day of a repeat, it is what the server writes", () => {
    const start = addDays(today, 3);
    const series: Write = [
      "plan-series.create",
      {
        id: "s1",
        title: "스터디",
        category: "appointment",
        rrule: monthlyRrule(Number(start.slice(8))),
        start,
      },
    ];
    const { shown, server } = both(
      [event("e1", "생일"), series],
      [
        someday("t1", "케이크", { parent: { kind: "item", id: "e1" } }),
        create("t2", "초 사기", { parent: { kind: "item", id: "e1" } }),
        someday("t3", "자료 챙기기", {
          parent: { kind: "occurrence", seriesId: "s1", originalDate: start },
        }),
      ],
    );
    expect(shown.items).toEqual(server);
    expect(childrenOf(shown, "e1").map((each) => each.id)).toEqual(["t1", "t2"]);
    expect(childrenOf(shown, occurrenceKeyOf("s1", start)).map((each) => each.id)).toEqual(["t3"]);
  });
});

describe("schedule.child-web.03: what hung on a plan that goes", () => {
  test("schedule.child-web.03: a plan discarded lets its to-dos go, and they stay where they are", () => {
    const { shown, server } = both(
      [
        event("e1", "생일"),
        someday("t1", "선물", { parent: { kind: "item", id: "e1" } }),
        create("t2", "케이크", { parent: { kind: "item", id: "e1" } }),
      ],
      [["plan-items.delete", { id: "e1" }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.map((each) => each.id)).toEqual(["t1", "t2"]);
    expect(server.every((each) => each.parent === undefined)).toBe(true);
  });

  test("schedule.child-web.03: a day taken out of a repeat lets its to-dos go", () => {
    const start = addDays(today, 3);
    const { shown, server } = both(
      [
        [
          "plan-series.create",
          {
            id: "s1",
            title: "스터디",
            category: "appointment",
            rrule: monthlyRrule(Number(start.slice(8))),
            start,
          },
        ],
        someday("t1", "자료", {
          parent: { kind: "occurrence", seriesId: "s1", originalDate: start },
        }),
      ],
      [["occurrences.exclude", { seriesId: "s1", date: start }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "t1")?.parent).toBeUndefined();
  });

  test("schedule.child-web.03: a repeat ended lets go the to-dos of the days it no longer makes", () => {
    const start = addDays(today, 3);
    const { shown, server } = both(
      [
        [
          "plan-series.create",
          {
            id: "s1",
            title: "스터디",
            category: "appointment",
            rrule: monthlyRrule(Number(start.slice(8))),
            start,
          },
        ],
        someday("t1", "자료", {
          parent: { kind: "occurrence", seriesId: "s1", originalDate: start },
        }),
      ],
      [["plan-series.delete", { id: "s1", today }]],
    );
    expect(shown.items).toEqual(server);
    expect(server.find((each) => each.id === "t1")?.parent).toBeUndefined();
  });
});

describe("schedule.child-web.04: a to-do follows its plan when the plan is postponed", () => {
  test("schedule.child-web.04: the plan postponed, its to-dos are still its to-dos by the key of the chain, and the one put on a day of its own stays there", () => {
    const { shown, server } = both(
      [
        plan("p1", "치과"),
        someday("t1", "서류", { parent: { kind: "item", id: "p1" } }),
        create("t2", "예약 확인", { parent: { kind: "item", id: "p1" } }),
      ],
      [
        [
          "plan-items.move",
          { id: "p1", newId: "p2", to: { kind: "date", on: addDays(later, 2) }, today },
        ],
      ],
    );
    expect(shown.items).toEqual(server);
    const key = childKeyOf(shown.items.find((each) => each.id === "p2") as PlanItem);
    expect(key).toBe("p1");
    expect(childrenOf(shown, key).map((each) => each.id)).toEqual(["t1", "t2"]);
    expect(server.find((each) => each.id === "t2")?.placement).toEqual({
      kind: "date",
      on: tomorrow,
    });
  });
});

describe("schedule.child-web.05: the to-dos of a plan are asked for by its key and tagged with the range the server names them by", () => {
  test("schedule.child-web.05: the key is the first plan of the chain, or the day of a repeat, and the tag is schedule:children:<key>", () => {
    expect(childKeyOf({ id: "p2", chainRoot: "p1" })).toBe("p1");
    expect(childKeyOf({ id: "p1" })).toBe("p1");
    expect(occurrenceKeyOf("s1", "2026-12-05")).toBe("s1/2026-12-05");
    expect(childrenScopeOf("p1")).toBe("schedule:children:p1");
    expect(childrenScopeOf("s1/2026-12-05")).toBe("schedule:children:s1/2026-12-05");
    expect(childrenInput("p1").where).toEqual({ parent: "p1" });
    expect(childrenQueryKey("p1").at(-1)).toEqual({ scope: "schedule:children:p1" });
  });

  test("schedule.child-web.05: the server's answer to a write that touches them names the same range", () => {
    const state = resetState(today, true);
    answer(state, event("e1", "생일"));
    answer(state, someday("t1", "선물"));
    const written = outcomeOf(state, [
      "plan-items.attach",
      { id: "t1", parent: { kind: "item", id: "e1" } },
    ]);
    expect(written.scopes).toContain(childrenScopeOf("e1"));
  });
});

describe("schedule.child-web.06: a to-do that cannot hang says why", () => {
  test("schedule.child-web.06: the fifty-first is refused by the server, and the refused write says what happened and what can be done", () => {
    const state = resetState(today, true);
    answer(state, event("e1", "생일"));
    for (let at = 0; at < 50; at += 1)
      answer(
        state,
        someday(`t${String(at).padStart(2, "0")}`, `할 일 ${at}`, {
          parent: { kind: "item", id: "e1" },
        }),
      );
    let failure: unknown;
    try {
      answer(state, someday("t99", "하나 더", { parent: { kind: "item", id: "e1" } }));
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Failed);
    const field = (failure as Failed).parts.field;
    expect(field).toBe("/parent");
    const refused: RejectedRow = {
      id: 1,
      owner: "u",
      operation: "plan-items.create",
      input: {},
      code: "INPUT_INVALID",
      field,
      refusedAt: 0,
    } as unknown as RejectedRow;
    expect(reasonOf(refused)).toBe(m.errors_parent());
    expect(m.errors_parent()).toContain("50개");
  });
});
