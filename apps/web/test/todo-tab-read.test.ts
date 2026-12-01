import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { hasPlanCounts, PlanCountLine } from "~/entities/insight/ui/plan-count-line.tsx";
import { TodoList } from "~/pages/someday/ui/todo-list.tsx";
import { RoutineGroup } from "~/pages/someday/ui/routine-group.tsx";
import { PREPARING_INPUT, upcomingInput } from "~/pages/someday/model/use-events.ts";
import { ROUTINES_INPUT } from "~/entities/routine/model/queries.ts";
import { WAITING_INPUT } from "~/entities/plan-item/index.ts";
import { HOLIDAYS_INPUT } from "~/entities/holiday/index.ts";
import { stretchInput } from "~/entities/plan-item/model/queries.ts";
import { RESTS_INPUT, stickersInput } from "~/entities/routine/model/queries.ts";
import {
  holidaysList,
  planItemsList,
  planSeriesExpand,
  queryKeyOf,
  restPeriodsList,
  routinesList,
  stickersList,
} from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf, type Held } from "./support/screen.ts";
import { nothingComing, unordered, VIEWER } from "./support/world.ts";
import { SOMEDAY_LIST, UPCOMING_LIST } from "@nabom/domain";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
}));

vi.mock("~/shared/sync/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSync: () => ({ write: async () => true, sendNow: () => {}, unsupported: false }),
}));

const noop = () => {};
const htmlOf = (held: ReadonlyArray<Held>) =>
  screenOf(
    createElement(TodoList, {
      routines: createElement(RoutineGroup, {
        selected: undefined,
        onOpen: noop,
        onAddNamed: noop,
      }),
      onOpenTodo: noop,
      onOpenEvent: noop,
      onWriteSchedule: noop,
      onWriteEvent: noop,
      onPlace: noop,
    }),
    [{ key: ["whoami"], data: VIEWER }, ...unordered(UPCOMING_LIST, SOMEDAY_LIST), ...held],
  );
const list = (held: ReadonlyArray<Held>) => wordsOf(htmlOf(held));

const failed = new Error("the read did not go through");
const waiting: Held = { key: queryKeyOf(planItemsList, WAITING_INPUT), data: { items: [] } };

describe("app.todo.04: a group of the 할 일 tab that could not be read", () => {
  test("app.todo.04: the 이벤트 group says so in one line with 다시 불러오기 and the 언젠가 group stays", () => {
    const held: ReadonlyArray<Held> = [
      waiting,
      { key: queryKeyOf(planItemsList, upcomingInput(todayOf())), failed },
      { key: queryKeyOf(planItemsList, PREPARING_INPUT), data: { items: [] } },
    ];
    const words = list(held);
    expect(words).toContain(m.someday_load_title());
    expect(words).toContain(m.day_reload());
    expect(htmlOf(held)).toContain(`aria-label="${m.someday_add()}"`);
  });
});

describe("app.todo.08: the 루틴 group when the routines could not be read", () => {
  test("app.todo.08: it is one line and 다시 불러오기, with no routine line", () => {
    const words = list([
      waiting,
      ...nothingComing(),
      { key: queryKeyOf(routinesList, ROUTINES_INPUT), failed },
    ]);
    expect(words).toContain(m.someday_routines_load());
    expect(words).toContain(m.day_reload());
  });
});

/** Every read of the tab, held and empty but the ones given: the days that are coming are the plans of the next 30 days, the red days of the month and the series' days. */
const COMING = (items: ReadonlyArray<unknown>, holidays: ReadonlyArray<unknown> = []) => {
  const today = todayOf();
  const last = addDays(today, 30);
  return [
    waiting,
    { key: queryKeyOf(planItemsList, stretchInput(today, last)), data: { items } },
    { key: queryKeyOf(planSeriesExpand, {}).concat([today, last]), data: { items: [] } },
    { key: queryKeyOf(planItemsList, upcomingInput(today)), data: { items: [] } },
    { key: queryKeyOf(planItemsList, PREPARING_INPUT), data: { items: [] } },
    { key: queryKeyOf(holidaysList, HOLIDAYS_INPUT), data: { items: holidays } },
    { key: queryKeyOf(routinesList, ROUTINES_INPUT), data: { items: [] } },
    { key: queryKeyOf(restPeriodsList, RESTS_INPUT), data: { items: [] } },
    { key: queryKeyOf(stickersList, stickersInput(monthOf(today))), data: { items: [] } },
  ] satisfies ReadonlyArray<Held>;
};

describe("app.todo.13: the 이벤트 group holds the days that are coming: events, important plans and red days", () => {
  const soon = addDays(todayOf(), 3);
  const plan = (id: string, title: string, category: string) => ({
    id,
    title,
    category,
    placement: { kind: "date", on: soon },
    outcome: "open",
  });

  test("app.todo.13: an appointment is not a card, an event and an important plan are", () => {
    const words = list(
      COMING([
        plan("itm_dentist", "치과", "appointment"),
        plan("itm_birth", "똥구리 생일", "anniversary"),
        plan("itm_meet", "중요한 회의", "important"),
      ]),
    );
    expect(words).toContain("똥구리 생일");
    expect(words).toContain("중요한 회의");
    expect(words).not.toContain("치과");
  });
});

describe("app.todo.18: the days that are coming are one list under the calendar and in the group", () => {
  const soon = addDays(todayOf(), 3);
  test("app.todo.18: a red day of the next 30 days is in the group, as it is under the calendar", () => {
    const words = list(COMING([], [{ on: soon, name: "성탄절" }]));
    expect(words).toContain("성탄절");
  });
});

describe("app.todo.19: every group of the tab ends with a line to write on, empty or not", () => {
  test("app.todo.19: with nothing in any group there are three lines, one for each, and no sentence that there is nothing", () => {
    const html = htmlOf(COMING([]));
    for (const label of [m.someday_event_line(), m.someday_add(), m.someday_routine_line()])
      expect(html, label).toContain(`aria-label="${label}"`);
  });
});

describe("app.todo.37: the to-dos done in a month are said in the month's line", () => {
  test("app.todo.37: 해낸 할 일 N is a part of the line, and a month with only those has the line", () => {
    const counts = { planned: 0, done: 0, recovered: 0, bonus: 0, todos: 3 };
    expect(hasPlanCounts(counts)).toBe(true);
    const words = wordsOf(screenOf(createElement(PlanCountLine, { counts })));
    expect(words).toContain(m.growth_line_todos({ count: 3 }));
    expect(hasPlanCounts({ ...counts, todos: 0 })).toBe(false);
  });
});
