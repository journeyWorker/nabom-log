import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { TodoList } from "~/pages/someday/ui/todo-list.tsx";
import { PREPARING_INPUT, upcomingInput } from "~/pages/someday/model/use-events.ts";
import { ROUTINES_INPUT } from "~/entities/routine/model/queries.ts";
import { WAITING_INPUT } from "~/entities/plan-item/index.ts";
import { planItemsList, queryKeyOf, routinesList } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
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
const list = (held: ReadonlyArray<Held>) =>
  wordsOf(
    screenOf(
      createElement(TodoList, {
        selection: {},
        onOpenTodo: noop,
        onOpenEvent: noop,
        onOpenRoutine: noop,
        onAddRoutine: noop,
        onWrite: noop,
      }),
      [{ key: ["whoami"], data: VIEWER }, ...held],
    ),
  );

const failed = new Error("the read did not go through");
const waiting: Held = { key: queryKeyOf(planItemsList, WAITING_INPUT), data: { items: [] } };

describe("app.todo.04: a group of the 할 일 tab that could not be read", () => {
  test("app.todo.04: the 이벤트 group says so in one line with 다시 불러오기 and the 언젠가 group stays", () => {
    const words = list([
      waiting,
      { key: queryKeyOf(planItemsList, upcomingInput(todayOf())), failed },
      { key: queryKeyOf(planItemsList, PREPARING_INPUT), data: { items: [] } },
    ]);
    expect(words).toContain(m.someday_load_title());
    expect(words).toContain(m.day_reload());
    expect(words).toContain(m.someday_add());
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
