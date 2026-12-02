import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { MonthView } from "~/widgets/day-calendar/ui/month-view.tsx";
import { MonthCards } from "~/pages/growth/ui/month-cards.tsx";
import { TodoList } from "~/pages/someday/ui/todo-list.tsx";
import { RoutineStrip } from "~/entities/routine/index.ts";
import { WAITING_INPUT } from "~/entities/plan-item/index.ts";
import { characters } from "~/shared/brand/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  planItemsList,
  queryKeyOf,
  routinesList,
  stickersList,
  restPeriodsList,
} from "~/shared/api/index.ts";
import { RESTS_INPUT, ROUTINES_INPUT, stickersInput } from "~/entities/routine/model/queries.ts";
import { formatShort, monthOf, shiftMonth, todayOf, weekdayOf } from "~/shared/lib/dates.ts";
import { screenOf, wordsOf, type Held } from "./support/screen.ts";
import { monthWorld, nothingComing, VIEWER } from "./support/world.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  Link: ({ to, children }: { to: string; children: unknown }) =>
    createElement("a", { href: to }, children as never),
}));

vi.mock("~/shared/sync/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useSync: () => ({ write: async () => true, sendNow: () => {}, unsupported: false }),
}));
const today = todayOf();
const thisMonth = monthOf(today);
const lastMonth = shiftMonth(thisMonth, -1);
const plan = (id: string, on: string) => ({
  id,
  title: id,
  category: "todo",
  placement: { kind: "date", on },
  outcome: "open",
});
const noop = () => {};
const month = (m: string, world = {}) =>
  screenOf(
    createElement(MonthView, { month: m, openDay: undefined, onSelectDay: noop }),
    monthWorld(m, world),
  );

/** What a grid says with no plan on it: the weekday letters and the day numbers, and nothing else. */
const gridOnly = (html: string): boolean =>
  wordsOf(html)
    .replaceAll(/\d+/g, "")
    .split(" ")
    .filter((word) => word !== "")
    .every((word) => word.length <= 1);

describe("data.onboarding.03: the start of an empty month", () => {
  test("data.onboarding.03: an empty month is the grid and nothing else: no line under it, no sentence", () => {
    const empty = month(thisMonth, { firstMonth: "empty" });
    expect(gridOnly(empty)).toBe(true);
    expect(wordsOf(empty)).not.toContain(m.calendar_add_today());
  });
});

describe("data.onboarding.04: the past has no start", () => {
  test("data.onboarding.04: last month, empty as it is, has no 오늘 일정 추가", () => {
    const html = month(lastMonth, { firstMonth: "empty" });
    expect(wordsOf(html)).not.toContain(m.calendar_add_today());
  });
});

describe("the someday tab", () => {
  const list = () =>
    createElement(TodoList, {
      routines: null,
      onOpenTodo: noop,
      onOpenEvent: noop,
      onWriteSchedule: noop,
      onWriteEvent: noop,
      onPlace: noop,
    });
  const held = (items: ReadonlyArray<unknown>): ReadonlyArray<Held> => [
    { key: ["whoami"], data: VIEWER },
    ...nothingComing(),
    { key: queryKeyOf(planItemsList, WAITING_INPUT), data: { items } },
  ];
  test("data.onboarding.05: with nothing written, the line to write a to-do is the only line of 언젠가", () => {
    const html = screenOf(list(), held([]));
    expect(html).not.toContain(characters.ttongguri.sit);
    expect(html).toContain(`aria-label="${m.someday_add()}"`);
  });

  test("data.onboarding.06: a plan put off from a day is in the list, with the day it was put off from", () => {
    const put = {
      id: "itm_a",
      title: "옷장 정리",
      category: "todo",
      placement: { kind: "someday" },
      outcome: "open",
      movedFrom: { id: "itm_b", on: today },
    };
    const html = screenOf(list(), held([put]));
    expect(wordsOf(html)).toContain("옷장 정리");
    expect(wordsOf(html)).toContain(m.someday_from({ date: formatShort(today) }));
  });
});

describe("the routine section of an account with no routine", () => {
  const section = (routines: ReadonlyArray<unknown>) =>
    screenOf(
      createElement(RoutineStrip, {
        date: today,
        online: true,
        onManage: noop,
        onRest: noop,
        onMake: noop,
      }),
      [
        { key: ["whoami"], data: VIEWER },
        { key: queryKeyOf(routinesList, ROUTINES_INPUT), data: { items: routines } },
        { key: queryKeyOf(restPeriodsList, RESTS_INPUT), data: { items: [] } },
        { key: queryKeyOf(stickersList, stickersInput(thisMonth)), data: { items: [] } },
      ],
    );

  test("data.onboarding.07: no routine line, and 루틴 만들기 once", () => {
    const words = wordsOf(section([]));
    expect(words).toContain(m.routine_make());
    expect(words.split(m.routine_make())).toHaveLength(2);
  });

  test("data.onboarding.08: a routine of today makes its line appear", () => {
    const routine = {
      id: "rtn_a",
      name: "운동",
      color: "green",
      order: 1,
      createdOn: "2026-01-01",
      dayRules: [{ from: "2026-01-01", days: [weekdayOf(today)] }],
    };
    const html = section([routine]);
    expect(html).toContain(m.routine_row_open({ name: "운동" }));
    expect(section([])).not.toContain(m.routine_row_open({ name: "운동" }));
  });
});

describe("data.onboarding.09: a day with nothing in an account that has plans", () => {
  test("data.onboarding.09: the empty day's cell reads as its date alone and draws no place", () => {
    const html = month(thisMonth, { items: [plan("a", today)], firstMonth: "has" });
    const emptyDay = today.endsWith("-01") ? "02" : "01";
    const [mo, d] = [Number(thisMonth.slice(5)), Number(emptyDay)];
    expect(html).toContain(`aria-label="${m.calendar_cell_label_empty({ month: mo, day: d })}"`);
    const cell = html.split(
      `aria-label="${m.calendar_cell_label_empty({ month: mo, day: d })}"`,
    )[1];
    const body = ((cell ?? "").split("</button>")[0] ?? "").replace(/^[^>]*>/, "");
    expect(body).not.toContain("<svg");
    expect(wordsOf(body).replaceAll(/\d+/g, "").trim()).toBe("");
  });
});

describe("data.onboarding.10: the quiet of an empty month", () => {
  test("data.onboarding.10: a past month with no plan says nothing in the calendar, and the growth tab has only the empty card (what gathers there, 이번 달 보기)", () => {
    expect(gridOnly(month(lastMonth, { firstMonth: "has" }))).toBe(true);
    const cards = {
      insight: {
        month: lastMonth,
        planned: 0,
        done: 0,
        recovered: 0,
        bonus: 0,
        routines: [],
        moods: [],
      },
      routines: { routines: [], byId: new Map(), status: "success", refetch: noop },
      emotions: {
        emotions: [],
        byId: new Map(),
        status: "success",
        stale: undefined,
        refetch: noop,
      },
      recovered: [],
      status: "success",
      insightStatus: "success",
      stale: undefined,
      retry: noop,
    };
    const moments = {
      months: [{ month: lastMonth, cards: [] }],
      status: "success",
      hasMore: false,
      loadingMore: false,
      moreFailed: false,
      stale: undefined,
      loadMore: noop,
      refetch: noop,
    };
    const html = screenOf(createElement(MonthCards, { month: lastMonth, cards, moments } as never));
    // onboarding-empty F5: the growth tab has growth-stats' one line and one start; nothing says the month is empty (J-2 of the design review of 2026.12.02-7)
    expect(wordsOf(html)).toBe(`${m.growth_empty()} ${m.growth_this_month()}`);
  });
});

describe("data.onboarding.11: the way into the restore", () => {
  test("data.onboarding.11: the calendar of a first month has no way into the restore: it is in the settings", () => {
    const html = month(thisMonth, { firstMonth: "empty" });
    expect(html).not.toContain(`href="/settings/import"`);
  });
});

describe("data.onboarding.12: a month that could not be read", () => {
  test("data.onboarding.12: the reason and 다시 시도 are there, the starts are not", () => {
    const words = wordsOf(month(thisMonth, { failing: ["items"], firstMonth: "empty" }));
    expect(words).toContain(m.calendar_load_title());
    expect(words).toContain(m.common_retry());
    expect(words).not.toContain(m.calendar_add_today());
  });
});
