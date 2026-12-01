// @vitest-environment jsdom
/**
 * The day's page after the first design review of the release (C-643 to C-656): the line that writes a plan, the routines'
 * circles, the count of the folded line, the turn of the day on the axis, the time sheet, the weather line's words.
 */
import { render } from "@testing-library/react";
import { expect, test, vi } from "vite-plus/test";
import { foldCounts } from "~/entities/routine/model/derive.ts";
import { routineFoldText } from "~/entities/routine/model/fold-text.ts";
import type { RoutineData } from "~/entities/routine/model/use-routine-data.ts";
import { m } from "~/shared/i18n/index.ts";
import { DEFAULT_DAY_START, setDayStart } from "~/shared/lib/day/index.ts";
import { TimePickerSheet } from "~/shared/ui/time-picker-sheet.tsx";
import {
  mockState,
  openApp,
  screen,
  serverIs,
  theDayAsDrawn,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { daysOpenAsTimetable } from "./support/day-world.ts";

vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });

useApp();
daysOpenAsTimetable();

/** The 10th of December 2026 at noon in Seoul, with the day beginning at the hour. */
const noon = (start = DEFAULT_DAY_START): void => {
  setDayStart(start);
  vi.setSystemTime(new Date(Date.UTC(2026, 11, 10, 3, 0)));
};

const ROUTINE = {
  id: "rtn_01930000-0000-7000-8000-000000000001",
  name: "책 읽기",
  color: "green",
  order: 1,
  createdOn: "2026-11-01",
  dayRules: [{ from: "2026-11-01", days: [0, 1, 2, 3, 4, 5, 6] }],
};
const ANYDAY = {
  id: "rtn_01930000-0000-7000-8000-000000000002",
  name: "명상",
  color: "blue",
  order: 2,
  createdOn: "2026-11-01",
  dayRules: [{ from: "2026-11-01", days: [] }],
};

test("app.day.34: the line that writes a plan is the one line of every list, in the band's list, and not a form with its own edge", async () => {
  noon();
  serverIs({ empty: true });
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn();
  const field = await within(day).findByRole("textbox", { name: m.day_add() });
  const line = field.closest("li");
  expect(line).not.toBeNull();
  // the line of `AddLine`: the one ink outline of the focus is its sign, and it is the last of a list
  expect(line?.className).toContain("focus-within:outline-selected-outline");
  expect(line?.parentElement?.tagName).toBe("UL");
  expect(field.closest("form")).toBeNull();
  expect(line?.querySelector("span.bg-primary")).not.toBeNull();
  // the whole line is the field's label: a press on the `+` writes on it, as a press on the words does
  await user.click(line?.querySelector("span.bg-primary") as HTMLElement);
  expect(document.activeElement).toBe(field);
});

test("app.day.35: a routine not stuck is the pale face and ring of its color, not the grey dotted place, and stuck it is its sticker", async () => {
  noon();
  serverIs({
    empty: true,
    seed: (state) => {
      state.routine.routines = [ROUTINE] as never;
    },
  });
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn();
  const mark = await within(day).findByRole("button", {
    name: m.routine_row_open({ name: "책 읽기" }),
  });
  const circle = mark.querySelector("[data-slot=routine-circle]");
  expect(circle).not.toBeNull();
  expect(circle?.className).toContain("bg-kind-todo-soft");
  expect(circle?.className).toContain("ring-kind-todo-mark");
  // the dotted place is gone from the line
  expect(mark.querySelector("[stroke-dasharray]")).toBeNull();
  await user.click(mark);
  await waitFor(() => expect(mockState().routine.stickers).toHaveLength(1));
  const stuck = await within(day).findByRole("button", {
    name: m.routine_row_done({ name: "책 읽기" }),
  });
  await waitFor(() => expect(stuck.querySelector("[data-slot=routine-circle]")).toBeNull());
  expect(stuck.querySelector("svg, img")).not.toBeNull();
});

const data = (stickers: RoutineData["stickers"]): RoutineData =>
  ({ routines: [ROUTINE, ANYDAY], rests: [], stickers, world: undefined }) as never;

test("app.day.36: the folded line counts the routines that have the day, and a routine with no weekday is a +1 only on a day it was stuck", () => {
  const none = foldCounts(data([]), "2026-12-10");
  expect(none).toEqual({ done: 0, total: 1, extra: 0 });
  expect(routineFoldText(none)).toBe(m.day_fold_routines({ done: 0, total: 1 }));
  const meditated = foldCounts(
    data([{ id: "stk_a", routineId: ANYDAY.id, on: "2026-12-10", kind: "planned" }] as never),
    "2026-12-10",
  );
  expect(meditated).toEqual({ done: 0, total: 1, extra: 1 });
  expect(routineFoldText(meditated)).toBe(
    m.day_fold_routines_extra({ done: 0, total: 1, extra: 1 }),
  );
  // only the routine with no weekday, and it is stuck: the line is the +1 alone
  const alone = {
    ...data([{ id: "stk_a", routineId: ANYDAY.id, on: "2026-12-10" }] as never),
    routines: [ANYDAY],
  } as never;
  expect(routineFoldText(foldCounts(alone, "2026-12-10"))).toBe(
    m.day_fold_routines_extra_only({ extra: 1 }),
  );
  // a day with no routine to say says nothing
  expect(routineFoldText({ done: 0, total: 0, extra: 0 })).toBeUndefined();
});

test("app.day.37: the line of midnight in a day that begins at six says the next day, and the line under the axis opens it", async () => {
  noon(6);
  serverIs({ empty: true });
  const { user } = await openApp("/day");
  const day = await theDayAsDrawn("2026-12-10");
  const turns = day.querySelectorAll("[data-slot=day-turn]");
  expect(turns).toHaveLength(1);
  expect(turns[0]?.textContent).toBe("12/11 금");
  expect(turns[0]?.closest("button")?.getAttribute("aria-label")).toBe(
    m.day_slot({ hour: `${m.time_am()} 12시` }),
  );
  // the day is one axis: the next day is a line under it that goes there, not more of the page
  expect(day.querySelectorAll("[data-slot=time-axis]")).toHaveLength(1);
  await user.click(within(day).getByRole("button", { name: new RegExp(m.day_next_day()) }));
  expect(await theDayAsDrawn("2026-12-11")).toBeTruthy();
  expect(window.location.pathname).toBe("/day/2026-12-11");
});

test("app.day.37: a day that begins at midnight has no turn to name: its first line is the day's own", async () => {
  noon(0);
  serverIs({
    empty: true,
    seed: (state) => {
      state.weather.dayStart = 0;
    },
  });
  await openApp("/day");
  const day = await theDayAsDrawn("2026-12-10");
  expect(day.querySelector("[data-slot=day-turn]")).toBeNull();
  expect(within(day).getByRole("button", { name: new RegExp(m.day_next_day()) })).toBeTruthy();
});

test("app.day.38: the time sheet's chosen line is the mark of a choice across its columns, and the columns are the one control (no second fields beside them)", () => {
  render(
    <TimePickerSheet
      open
      onOpenChange={() => undefined}
      title="시작"
      value="09:00"
      onDone={() => undefined}
    />,
  );
  const group = screen.getByRole("group", { name: m.time_picker_label() });
  expect(group.querySelector(".selected-mark")).not.toBeNull();
  expect(group.innerHTML).not.toContain("bg-selected");
  expect(within(group).getAllByRole("listbox")).toHaveLength(3);
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("app.day.39: the hint of a free place on an empty day is the quiet text colour at full strength", async () => {
  noon();
  serverIs({ empty: true });
  await openApp("/day");
  const day = await theDayAsDrawn();
  const hint = (await within(day).findByText(m.day_slot_hint())).closest("span") as HTMLElement;
  expect(hint.className).toContain("text-muted-foreground");
  expect(hint.className).toContain("opacity-100");
  expect(hint.className).not.toContain("opacity-60");
});

test("app.day.40: with no weather the weather's own line has no width, so the way to choose the place stands where the date does", async () => {
  noon();
  serverIs({ empty: true });
  await openApp("/day");
  const day = await theDayAsDrawn();
  const link = await within(day).findByRole("link", { name: m.weather_pick_region() });
  const slot = day.querySelector("[data-slot=weather]") as HTMLElement;
  expect(slot.className).toContain("empty:hidden");
  expect(slot.textContent).toBe("");
  expect(link.parentElement?.className).not.toMatch(/gap-/);
});
