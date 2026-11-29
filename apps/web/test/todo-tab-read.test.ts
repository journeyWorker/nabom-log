import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { TodoList } from "~/pages/someday/ui/todo-list.tsx";
import { RoutineGroup } from "~/pages/someday/ui/routine-group.tsx";
import { PREPARING_INPUT, upcomingInput } from "~/pages/someday/model/use-events.ts";
import { ROUTINES_INPUT } from "~/entities/routine/model/queries.ts";
import { WAITING_INPUT } from "~/entities/plan-item/index.ts";
import { planItemsList, queryKeyOf, routinesList } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf, type Held } from "./support/screen.ts";
import { VIEWER } from "./support/world.ts";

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
      routines: createElement(RoutineGroup, { selected: undefined, onOpen: noop, onAdd: noop }),
      onOpenTodo: noop,
      onOpenEvent: noop,
      onWrite: noop,
      onPlace: noop,
    }),
    [{ key: ["whoami"], data: VIEWER }, ...held],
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
  test("app.todo.08: it is one line and 다시 불러오기, with no routine and no empty line", () => {
    const words = list([waiting, { key: queryKeyOf(routinesList, ROUTINES_INPUT), failed }]);
    expect(words).toContain(m.someday_routines_load());
    expect(words).toContain(m.day_reload());
    expect(words).not.toContain(m.someday_routines_empty());
  });
});

describe("app.todo.13: the 이벤트 group holds events and no other plan", () => {
  const soon = addDays(todayOf(), 3);
  const plan = (id: string, title: string, category: string) => ({
    id,
    title,
    category,
    placement: { kind: "date", on: soon },
    outcome: "open",
  });
  const prep = {
    id: "itm_prep",
    title: "예약 전화",
    category: "todo",
    placement: { kind: "someday" },
    outcome: "open",
    parent: { kind: "item", id: "itm_dentist" },
  };

  test("app.todo.13: an appointment with a to-do hanging on it is not a card, and an event in 30 days is", () => {
    const items = [
      plan("itm_dentist", "치과", "appointment"),
      plan("itm_birth", "똥구리 생일", "anniversary"),
    ];
    const words = list([
      waiting,
      { key: queryKeyOf(planItemsList, upcomingInput(todayOf())), data: { items } },
      { key: queryKeyOf(planItemsList, PREPARING_INPUT), data: { items: [prep] } },
    ]);
    expect(words).toContain("똥구리 생일");
    expect(words).not.toContain("치과");
  });
});
