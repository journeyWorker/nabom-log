// @vitest-environment jsdom
/**
 * The cells draw no to-do (D108, 또뚱이 #80): a plan of the kind 할 일 has no circle, sticker, title, band, acorn or arrow
 * in any calendar, and is not in a cell's `+N` or its name. Its day page, the to-do tab and the growth tab's numbers
 * still have it. The days are last month's: all of it is over whatever day the tests run on.
 */
import type { PlanItemState } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatShort, monthOf, partsOf, shiftMonth, todayOf } from "~/shared/lib/dates.ts";
import { euro } from "~/shared/lib/josa.ts";
import { newId } from "~/shared/lib/ids.ts";
import {
  device,
  goTo,
  openApp,
  refusedWrites,
  screen,
  serverDoes,
  serverIs,
  theDay,
  untilSettled,
  useApp,
  waitFor,
  within,
  type Opened,
} from "./support/dom.tsx";
import { plan } from "./support/day-world.ts";

useApp();

const today = todayOf();
const month = shiftMonth(monthOf(today), -1);
const day = (n: number): string => `${month}-${String(n).padStart(2, "0")}`;
const { year, month: monthNumber } = partsOf(day(1));

const todo = (on: string, title: string, extra: Partial<PlanItemState> = {}): PlanItemState =>
  plan(on, title, { category: "todo", ...extra });
const doneOn = (on: string): Partial<PlanItemState> =>
  ({ outcome: "done", doneOn: on }) as Partial<PlanItemState>;
const spanTo = (to: string): Partial<PlanItemState> =>
  ({ when: { kind: "span", to } }) as Partial<PlanItemState>;

/** An account that holds these plans and nothing else. */
const accountHolds = (items: ReadonlyArray<PlanItemState>): void => {
  serverIs({
    empty: true,
    seed: (state) => {
      state.items = [...items] as never;
    },
  });
};

/** The calendar tab on last month, once the month's cells hold what was read. */
const openCalendar = async () => {
  device.viewport(390, 844);
  const opened = await openApp(`/calendar?m=${month}`);
  await monthDrawn();
  return opened;
};
const monthGrid = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(
    `[role=group][aria-label="${m.calendar_grid_label({ year, month: monthNumber })}"]`,
  );
const monthDrawn = (): Promise<void> =>
  waitFor(() => expect(monthGrid()?.getAttribute("aria-busy")).toBe("false"), { timeout: 8000 });

const cellOf = (date: string, root: ParentNode | null = monthGrid()): HTMLElement => {
  const found = root?.querySelector<HTMLElement>(`[data-date="${date}"]`);
  if (found === null || found === undefined) throw new Error(`no cell of ${date}`);
  return found;
};
const nameOf = (date: string, root?: ParentNode | null): string =>
  cellOf(date, root).getAttribute("aria-label") ?? "";
/** The circles of a cell: its places are 20px, the circles of its title chips (96px and wider) 14px. */
const circlesOf = (cell: HTMLElement, px: 20 | 14): ReadonlyArray<string> =>
  [...cell.querySelectorAll<HTMLElement>("[data-slot=kind-circle]")]
    .filter((circle) => circle.style.width === `${px}px`)
    .map(
      (circle) => `${circle.dataset["kind"]}${circle.dataset["done"] === undefined ? "" : " done"}`,
    );
/** A cell's name: its plans, and the ones done when there are some (the days are last month's: all of them have come). */
const label = (n: number, count: number, done: number): string =>
  done === 0
    ? m.calendar_cell_label({ month: monthNumber, day: n, count })
    : `${m.calendar_cell_label({ month: monthNumber, day: n, count })}, ${m.calendar_cell_done({ count: done })}`;
const emptyLabel = (n: number): string =>
  m.calendar_cell_label_empty({ month: monthNumber, day: n });

/** A cell that draws nothing but its number: no circle, no sticker, no acorn, no arrow, no band. */
const drawsNothing = (n: number): void => {
  const cell = cellOf(day(n));
  expect(cell.querySelector("[data-slot=kind-circle]")).toBeNull();
  expect(cell.querySelector("svg")).toBeNull();
  expect(cell.textContent).toBe(String(n));
  expect(cell.getAttribute("aria-label")).toBe(emptyLabel(n));
};

describe("schedule.month.09: an appointment and a to-do on one day", () => {
  test("schedule.month.09: the cell has the appointment's circle alone, and its name counts one plan", async () => {
    accountHolds([plan(day(10), "병원"), todo(day(10), "책 읽기")]);
    await openCalendar();
    const cell = cellOf(day(10));
    expect(circlesOf(cell, 20)).toEqual(["appointment"]);
    expect(circlesOf(cell, 14)).toEqual(["appointment"]);
    expect(cell.querySelector("[data-kind=todo]")).toBeNull();
    expect(cell.textContent).not.toContain("책 읽기");
    expect(nameOf(day(10))).toBe(label(10, 1, 0));
  });
});

describe("schedule.month.10: a to-do done and an appointment done on one day", () => {
  test("schedule.month.10: the appointment has its sticker in the cell and the to-do has none", async () => {
    accountHolds([
      plan(day(11), "병원", doneOn(day(11))),
      todo(day(11), "책 읽기", doneOn(day(11))),
    ]);
    await openCalendar();
    const cell = cellOf(day(11));
    expect(circlesOf(cell, 20)).toEqual(["appointment done"]);
    expect(cell.querySelector("[data-kind=todo]")).toBeNull();
    expect(nameOf(day(11))).toBe(label(11, 1, 1));
  });
});

describe("schedule.month.11: an appointment and seven to-dos on one day", () => {
  test("schedule.month.11: one circle and no +N: the to-dos are not counted in the cell", async () => {
    accountHolds([
      plan(day(12), "병원"),
      ...Array.from({ length: 7 }, (_, at) => todo(day(12), `할 일 ${at + 1}`)),
    ]);
    await openCalendar();
    const cell = cellOf(day(12));
    expect(circlesOf(cell, 20)).toEqual(["appointment"]);
    expect(cell.textContent).not.toMatch(/\+\d/);
    expect(nameOf(day(12))).toBe(label(12, 1, 0));
  });
});

describe("schedule.month.12: the titles and the bands", () => {
  test("schedule.month.12: a wide cell writes the appointment's title alone, and only the appointment over two days has a band", async () => {
    accountHolds([
      plan(day(13), "병원"),
      todo(day(13), "빨래"),
      todo(day(13), "장 보기"),
      plan(day(15), "제주 여행", spanTo(day(16))),
      todo(day(18), "이사 준비", spanTo(day(19))),
    ]);
    await openCalendar();
    const cell = cellOf(day(13));
    expect(circlesOf(cell, 14)).toEqual(["appointment"]);
    expect(cell.textContent).toContain("병원");
    expect(cell.textContent).not.toContain("빨래");
    expect(cell.textContent).not.toContain("장 보기");
    // the appointment's band runs over its two days
    for (const n of [15, 16])
      expect(
        cellOf(day(n)).querySelector("[data-slot=cell-bands] .bg-kind-appointment-mark"),
      ).not.toBeNull();
    // the to-do's two days have the month's lane line, and nothing in it
    for (const n of [18, 19]) {
      expect(cellOf(day(n)).querySelector(".bg-kind-todo-mark")).toBeNull();
      expect(nameOf(day(n))).toBe(emptyLabel(n));
    }
  });

  test("schedule.month.12: a month whose only plan over two days is a to-do has no line of bands, so its cells keep their room", async () => {
    accountHolds([plan(day(10), "병원"), todo(day(18), "이사 준비", spanTo(day(19)))]);
    await openCalendar();
    expect(monthGrid()?.querySelector("[data-slot=cell-bands]")).toBeNull();
    expect(cellOf(day(10)).querySelector("[data-kind=appointment]")).not.toBeNull();
  });
});

describe("schedule.month.13: a day with only to-dos", () => {
  test("schedule.month.13: its cell is the cell of a day with nothing, its name counts no plan, and the day it opens has the to-do", async () => {
    accountHolds([plan(day(10), "병원"), todo(day(20), "빨래")]);
    const { user } = await openCalendar();
    drawsNothing(20);
    drawsNothing(21);
    await user.click(cellOf(day(20)));
    await waitFor(() => expect(window.location.pathname).toBe(`/day/${day(20)}`));
    expect(
      await within(await theDay(day(20))).findByRole("button", {
        name: m.day_row_open({ title: "빨래" }),
      }),
    ).toBeTruthy();
  });
});

describe("schedule.month.14: a to-do done early and a to-do postponed", () => {
  test("schedule.month.14: no acorn on the day it was done and no arrow on the day it left, while the day pages keep the bonus sticker and the postponement", async () => {
    const origin = todo(day(23), "옷장 정리", { movedTo: { kind: "date", on: day(26) } });
    const moved: PlanItemState = {
      ...todo(day(26), "옷장 정리"),
      id: newId("itm"),
      movedFrom: { id: origin.id, on: day(23) },
      chainRoot: origin.id,
      chainRootOn: day(23),
    } as PlanItemState;
    accountHolds([
      plan(day(10), "병원"),
      todo(day(25), "책 30쪽 읽기", doneOn(day(22))),
      origin,
      moved,
    ]);
    const { user } = await openCalendar();
    drawsNothing(22);
    drawsNothing(23);
    expect(nameOf(day(22))).not.toContain(m.calendar_cell_bonus({ count: 1 }));
    expect(nameOf(day(23))).not.toContain(m.calendar_cell_postponed({ count: 1 }));
    await user.click(cellOf(day(22)));
    const bonusDay = await theDay(day(22));
    await waitFor(() => expect(bonusDay.textContent).toContain(m.day_summary_bonus({ count: 1 })));
    await goTo(`/day/${day(23)}`);
    const postponedDay = await theDay(day(23));
    const to = formatShort(day(26));
    expect(
      await within(postponedDay).findByRole("img", {
        name: m.day_row_postponed({ title: "옷장 정리", to, ro: euro(to) }),
      }),
    ).toBeTruthy();
    expect(postponedDay.textContent).toContain(m.day_summary_postponed({ count: 1 }));
  });
});

describe("schedule.month.15: the growth tab's numbers", () => {
  test("schedule.month.15: the plans and the done of the month count its to-dos", async () => {
    accountHolds([
      todo(day(5), "빨래", doneOn(day(5))),
      todo(day(6), "장 보기"),
      plan(day(7), "병원", doneOn(day(7))),
    ]);
    device.viewport(390, 844);
    await openApp(`/growth?m=${month}`);
    const line = m.growth_line_planned({ total: 3, done: 2 });
    await waitFor(() => expect(document.body.textContent).toContain(line), { timeout: 8000 });
  });
});

/** On the page of a plan: its category is turned to `to` and saved, and the page has gone back by itself (its way back would undo a move made before it). */
const turnCategory = async (
  user: Opened["user"],
  item: PlanItemState,
  to: string,
): Promise<void> => {
  if (item.placement.kind !== "date") throw new Error("a plan on a day");
  await goTo(`/day/${item.placement.on}/items/${item.id}`);
  await user.click(await screen.findByRole("radio", { name: to }));
  await user.click(await screen.findByRole("button", { name: m.common_save() }));
  await waitFor(() => expect(window.location.pathname).not.toContain("/items/"));
};

describe("schedule.month.16: the category is changed", () => {
  test("schedule.month.16: an appointment turned to a to-do leaves its cell, and a to-do turned to an event comes into its cell", async () => {
    const appointment = plan(day(10), "병원");
    const chore = todo(day(11), "엄마 선물");
    accountHolds([appointment, chore, plan(day(5), "치과")]);
    const { user } = await openCalendar();
    expect(circlesOf(cellOf(day(10)), 20)).toEqual(["appointment"]);
    expect(circlesOf(cellOf(day(11)), 20)).toEqual([]);
    await turnCategory(user, appointment, m.common_category_todo());
    await untilSettled();
    await turnCategory(user, chore, m.common_category_anniversary());
    await untilSettled();
    await goTo(`/calendar?m=${month}`);
    await monthDrawn();
    await waitFor(() => expect(circlesOf(cellOf(day(11)), 20)).toEqual(["anniversary"]));
    expect(circlesOf(cellOf(day(10)), 20)).toEqual([]);
    expect(nameOf(day(10))).toBe(emptyLabel(10));
    expect(nameOf(day(11))).toBe(label(11, 1, 0));
  });
});

describe("schedule.month.17: the server refuses the change of category", () => {
  test("schedule.month.17: the cell is what the server knows: the appointment's circle is there again", async () => {
    const appointment = plan(day(10), "병원");
    accountHolds([appointment]);
    const { user } = await openCalendar();
    expect(circlesOf(cellOf(day(10)), 20)).toEqual(["appointment"]);
    serverDoes("reject");
    await turnCategory(user, appointment, m.common_category_todo());
    await waitFor(async () => expect(await refusedWrites()).toHaveLength(1), { timeout: 5000 });
    await goTo(`/calendar?m=${month}`);
    await monthDrawn();
    await waitFor(() => expect(circlesOf(cellOf(day(10)), 20)).toEqual(["appointment"]));
    expect(nameOf(day(10))).toBe(label(10, 1, 0));
  });
});

describe("schedule.month.18: the calendar that chooses a day", () => {
  test("schedule.month.18: in 일정 적기's calendar a to-do has no circle, no chip and no count in its cell, while an appointment has its circle", async () => {
    const tomorrow = addDays(today, 1);
    serverIs({
      empty: true,
      seed: (state) => {
        state.items = [todo(today, "빨래"), plan(tomorrow, "치과")] as never;
      },
    });
    device.viewport(390, 844);
    await openApp("/someday/write/schedule");
    await waitFor(() => expect(nameOf(tomorrow, document)).toContain("일정 1개"), {
      timeout: 8000,
    });
    expect(circlesOf(cellOf(tomorrow, document), 20)).toEqual(["appointment"]);
    const cell = cellOf(today, document);
    expect(cell.querySelector("[data-slot=kind-circle]")).toBeNull();
    expect(cell.textContent).not.toContain("빨래");
    expect(cell.getAttribute("aria-label")).not.toContain("일정");
  });
});
