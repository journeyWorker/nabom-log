import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { TodoList } from "~/pages/someday/ui/todo-list.tsx";
import { applyPending } from "~/entities/plan-item/model/overlay.ts";
import { datedEntries, somedayEntries } from "~/entities/plan-item/model/entry.ts";
import { WAITING_INPUT } from "~/entities/plan-item/model/queries.ts";
import type { Snapshot } from "~/entities/plan-item/model/snapshot.ts";
import { monthNumbersOf } from "~/pages/album/model/month-summary.ts";
import { planItemsList, queryKeyOf } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import type { OutboxRow } from "~/shared/outbox/index.ts";
import { screenOf, wordsOf } from "./support/screen.ts";
import { nothingComing, VIEWER } from "./support/world.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
}));

vi.mock("~/shared/sync/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSync: () => ({ write: async () => true, sendNow: () => {}, unsupported: false }),
}));

const noop = () => {};
const list = () =>
  createElement(TodoList, {
    routines: null,
    onOpenTodo: noop,
    onOpenEvent: noop,
    onWriteSchedule: noop,
    onWriteEvent: noop,
    onPlace: noop,
  });

describe("schedule.someday.09: a someday list that could not be read", () => {
  test("schedule.someday.09: the reason and 다시 불러오기 are there, and no row is", () => {
    const html = screenOf(list(), [
      { key: ["whoami"], data: VIEWER },
      ...nothingComing(),
      {
        key: queryKeyOf(planItemsList, WAITING_INPUT),
        failed: new Error("the read did not go through"),
      },
    ]);
    const words = wordsOf(html);
    expect(words).toContain(m.someday_load_title());
    expect(words).toContain(m.day_reload());
    expect(html).not.toContain(`aria-label="${m.someday_add()}"`);
  });
});

describe("schedule.someday.10: a plan put off to someday leaves its day's count", () => {
  const AS_OF = "2026-11-26";
  const row = (operation: string, input: object): OutboxRow => ({
    key: operation,
    owner: "usr_a",
    operation,
    input,
    createdAt: 0,
  });
  const item = (id: string, on: string) => ({
    id,
    title: id,
    category: "todo" as const,
    placement: { kind: "date" as const, on },
    outcome: "open" as const,
  });
  const base: Snapshot = {
    items: [item("a", "2026-11-24"), item("b", "2026-11-24")],
    occurrences: [],
    series: [],
  };
  const context = { today: AS_OF, from: "2026-11-01", to: "2026-11-30" };

  test("schedule.someday.10: the day counts one plan less, the list has the plan, and the month counts it nowhere", () => {
    expect(monthNumbersOf(base, "2026-11", AS_OF).planned).toBe(2);
    const moved = applyPending(
      base,
      [row("plan-items.move", { id: "b", newId: "c", to: { kind: "someday" } })],
      context,
    );
    expect(monthNumbersOf(moved, "2026-11", AS_OF).planned).toBe(1);
    expect(somedayEntries(moved).map((entry) => entry.title)).toEqual(["b"]);
    expect(datedEntries(moved).filter((entry) => entry.state !== "postponed")).toHaveLength(1);
    expect(monthNumbersOf(moved, "2026-12", AS_OF).planned).toBe(0);
  });
});
