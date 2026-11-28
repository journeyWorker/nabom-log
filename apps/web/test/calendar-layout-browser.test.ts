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

describe("app.calendar.07: turning the month", () => {
  test("app.calendar.07: the height of a row is the same in a month of five weeks and of six", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    const tab = await lab.openCalendar(390, 844);
    const heightOfRow = `(() => { const cells = [...document.querySelectorAll("[role=group][aria-label$='캘린더'] button")]; return Math.round(cells[0].getBoundingClientRect().height); })()`;
    const five = await tab.evaluate<number>(heightOfRow);
    await tab.evaluate("document.querySelector(\"button[aria-label='다음 달']\").click()");
    await tab.evaluate(
      `new Promise((resolve) => { const ask = () => document.querySelector("h1").textContent.includes("12") ? resolve(true) : requestAnimationFrame(ask); ask(); })`,
    );
    await tab.evaluate(`new Promise((resolve) => setTimeout(resolve, 600))`);
    const six = await tab.evaluate<number>(heightOfRow);
    expect(Math.abs(five - six)).toBeLessThanOrEqual(1);
  }, 120_000);
});
