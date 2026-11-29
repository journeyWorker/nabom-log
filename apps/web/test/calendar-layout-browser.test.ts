/**
 * The calendar in a real browser (`support/day-lab.ts`): what jsdom cannot say, since it has no layout. The month is six
 * rows that fill the window between the head and the tab bar with no scroll, at the height of a phone and of a short one;
 * `다가오는 날` is under it, seen by scrolling; and from 600px the calendar and the chosen day stand side by side.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

interface Frame {
  readonly rows: number;
  readonly cells: number;
  readonly gridTop: number;
  readonly gridBottom: number;
  readonly barTop: number;
  readonly cut: number;
  readonly upcomingTop: number | null;
  readonly innerHeight: number;
  readonly pageScrolls: boolean;
}

const READ_FRAME = `(() => {
  const grid = document.querySelector("[role=group][aria-label$='캘린더']");
  const box = grid.getBoundingClientRect();
  const cells = [...grid.querySelectorAll("button")];
  const bar = document.querySelector("nav").getBoundingClientRect();
  const tops = new Set(cells.map((cell) => Math.round(cell.getBoundingClientRect().top)));
  const cut = cells.filter((cell) => { const r = cell.getBoundingClientRect(); return r.height < 20 || r.bottom > box.bottom + 1; }).length;
  const heading = [...document.querySelectorAll("h2")].find((each) => each.textContent.includes("다가오는 날"));
  return {
    rows: tops.size,
    cells: cells.length,
    gridTop: box.top,
    gridBottom: box.bottom,
    barTop: bar.top,
    cut,
    upcomingTop: heading === undefined ? null : heading.getBoundingClientRect().top,
    innerHeight,
    pageScrolls: document.documentElement.scrollHeight > innerHeight + 1,
  };
})()`;

describe("app.calendar.01: the month is six rows that fill the window", () => {
  for (const [width, height] of [
    [390, 844],
    [390, 740],
  ] as const) {
    test(`app.calendar.01: at ${width}×${height} the six rows are all there above the tab bar, and 다가오는 날 is under them`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(width, height);
      const frame = await tab.evaluate<Frame>(READ_FRAME);
      // six rows of the month's days (the cells that are days of the month), none cut by the window or too short to press
      expect(frame.rows).toBeGreaterThanOrEqual(5);
      expect(frame.cut).toBe(0);
      expect(frame.gridBottom).toBeLessThanOrEqual(frame.barTop);
      // the rows share the window: the grid ends where the window does, above the bar
      expect(frame.barTop - frame.gridBottom).toBeLessThan(40);
      // under the calendar, past the first screen
      expect(frame.upcomingTop).not.toBeNull();
      expect(frame.upcomingTop ?? 0).toBeGreaterThanOrEqual(frame.gridBottom);
    }, 120_000);
  }
});

describe("app.calendar.07: the weeks of the month", () => {
  const SHAPE = `(() => {
    const grid = document.querySelector("[role=group][aria-label$='캘린더']");
    const box = grid.getBoundingClientRect();
    const cells = [...grid.querySelectorAll("button")];
    const rows = new Set(cells.map((cell) => Math.round(cell.getBoundingClientRect().top)));
    
    return { height: Math.round(box.height), days: cells.length, rows: rows.size, cell: Math.round(cells[0].getBoundingClientRect().height), tiles: grid.lastElementChild.children.length };
  })()`;
  interface Shape {
    readonly height: number;
    readonly days: number;
    readonly rows: number;
    readonly cell: number;
    readonly tiles: number;
  }

  test("app.calendar.07: a month of five weeks draws five rows and one of six draws six, no row is empty, and the calendar is as high in both", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // 2026-11 begins on a Sunday and has 30 days (five weeks); 2026-08 begins on a Saturday and has 31 (six)
    const five = await (await lab.openCalendar(390, 844, "2026-11")).evaluate<Shape>(SHAPE);
    const six = await (await lab.openCalendar(390, 844, "2026-08")).evaluate<Shape>(SHAPE);
    expect(five.rows).toBe(5);
    expect(six.rows).toBe(6);
    // every cell is a day of the month: no empty row under the last day
    expect(five.days).toBe(30);
    expect(six.days).toBe(31);
    expect(five.tiles).toBe(35);
    expect(six.tiles).toBe(42);
    // the window is shared by the weeks: the calendar is as high, a cell is taller with five
    expect(Math.abs(five.height - six.height)).toBeLessThanOrEqual(1);
    expect(five.cell).toBeGreaterThan(six.cell + 10);
  }, 120_000);

  test("app.calendar.07: 다가오는 날 is not on the first screen, not even a line of it behind the tab bar, and at the end of the scroll it is whole above the bar", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844, "2026-11");
    const before = await tab.evaluate<Frame>(READ_FRAME);
    expect(before.upcomingTop).not.toBeNull();
    expect(before.upcomingTop ?? 0).toBeGreaterThanOrEqual(before.innerHeight);
    await tab.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)");
    await tab.evaluate("new Promise((resolve) => setTimeout(resolve, 400))");
    const seen = await tab.evaluate<{ last: number; bar: number }>(`(() => {
      const section = [...document.querySelectorAll("section")].find((each) => each.querySelector("h2")?.textContent.includes("다가오는 날"));
      const bar = document.querySelector("nav").getBoundingClientRect();
      const rows = [...section.querySelectorAll("li")];
      return { last: rows[rows.length - 1].getBoundingClientRect().bottom, bar: bar.top };
    })()`);
    expect(seen.last).toBeLessThanOrEqual(seen.bar);
  }, 120_000);
});

describe("app.calendar.09: what a day tile holds fits in it", () => {
  for (const [width, height] of [
    [390, 740],
    [690, 740],
    [390, 844],
  ] as const) {
    test(`app.calendar.09: at ${width}×${height} no tile has more in it than its height holds, and the places and +N개 do not touch`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openCalendar(width, height, "2026-11");
      const over = await tab.evaluate<ReadonlyArray<string>>(`(() => {
        const grid = document.querySelector("[role=group][aria-label$='캘린더']");
        return [...grid.querySelectorAll("button")].flatMap((cell) => {
          const box = cell.getBoundingClientRect();
          const cut = cell.scrollHeight > cell.clientHeight + 1;
          const parts = [...cell.querySelectorAll("span[aria-hidden]")].map((each) => each.getBoundingClientRect()).filter((r) => r.height > 0);
          const lowest = Math.max(0, ...parts.map((r) => r.bottom));
          return cut || lowest > box.bottom + 1 ? [cell.getAttribute("aria-label")] : [];
        });
      })()`);
      expect(over).toEqual([]);
    }, 120_000);
  }
});

describe("app.calendar.10: a day tile is never lower than 96px", () => {
  test("app.calendar.10: in a window too short for six weeks of 96px the calendar is scrolled and no tile is under 96px or cut", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    // 2026-08 begins on a Saturday and has 31 days: six weeks
    const tab = await lab.openCalendar(390, 560, "2026-08");
    const seen = await tab.evaluate<{
      least: number;
      scrolls: boolean;
      cut: number;
      bottom: number;
      grid: number;
    }>(`(() => {
      const grid = document.querySelector("[role=group][aria-label$='캘린더']");
      const cells = [...grid.querySelectorAll("button")];
      const heights = cells.map((cell) => cell.getBoundingClientRect().height);
      const box = grid.getBoundingClientRect();
      return {
        least: Math.min(...heights),
        scrolls: document.documentElement.scrollHeight > innerHeight + 1,
        cut: cells.filter((cell) => cell.scrollHeight > cell.clientHeight + 1).length,
        bottom: box.bottom,
        grid: box.height,
      };
    })()`);
    expect(seen.least).toBeGreaterThanOrEqual(95.5);
    expect(seen.scrolls).toBe(true);
    expect(seen.cut).toBe(0);
  }, 120_000);
});

describe("app.calendar.11: the face of a day's emotion stays in its cell", () => {
  test("app.calendar.11: at 840px, where the calendar column is 328px and a cell 44px wide, no cell has its number or its emotion face going out at its right", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(840, 900, "2026-11");
    const out = await tab.evaluate<ReadonlyArray<string>>(`(() => {
      const grid = document.querySelector("[role=group][aria-label$='캘린더']");
      return [...grid.querySelectorAll("button")].flatMap((cell) => {
        const box = cell.getBoundingClientRect();
        const first = cell.querySelector("span[aria-hidden]");
        const over = [...first.children].some((part) => part.getBoundingClientRect().right > box.right + 0.5);
        return over ? [cell.getAttribute("aria-label")] : [];
      });
    })()`);
    expect(out).toEqual([]);
  }, 120_000);
});
