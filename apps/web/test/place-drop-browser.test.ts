/**
 * A row of 언젠가 carried over a day of the `날짜에 놓기` month beside the list (1280px), in a real Chrome over the mock
 * server: the day it is over is outlined with a dashed line that is not the chosen day's solid one (D104, D60); a day only
 * passed over is not chosen, one it stays 600ms on is (place-on-date F7) and keeps its dashed line inside the solid one
 * (QA 2026.12.01-5 P2-1). jsdom has no layout: the outline and the shadow are asked of the computed styles here.
 */
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, hold, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeEach(async () => {
  // a page open as six strikes has yesterday for its chosen day, which is barred and no place to put a row on
  release = holdPagesAt("2026-12-15T14:00:00+09:00");
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.quit();
  release?.();
});

const CHOSEN = `document.querySelector("[data-place-day][aria-current=date]")`;
/** A day of the month after the chosen one (the chosen day is today: the days before it are barred). */
const LATER = `[...document.querySelectorAll("[data-place-day]")].filter((cell) => cell.dataset.placeDay > ${CHOSEN}.dataset.placeDay)[3]`;

interface Look {
  readonly label: string;
  readonly current: boolean;
  readonly over: boolean;
  readonly style: string;
  readonly width: string;
  readonly offset: string;
  readonly shadow: string;
}

const look = (tab: Tab, find: string): Promise<Look> =>
  tab.evaluate<Look>(
    `(() => { const cell = ${find}; const style = getComputedStyle(cell); return { label: cell.getAttribute("aria-label"), current: cell.hasAttribute("aria-current"), over: cell.hasAttribute("data-drop-over"), style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset, shadow: style.boxShadow }; })()`,
  );

/** How far into the cell the 2px line of `selected-mark` reaches (0: it has none), and the band of the outline: [from, to] inside the edge. */
const shadowReach = (shadow: string): number =>
  shadow === "none" ? 0 : Number(/(\d+(?:\.\d+)?)px inset/.exec(shadow)?.[1] ?? 0);

const openPlace = async (): Promise<Tab> => {
  const tab = await lab!.openSomeday(1280, 800);
  await untilTrue(tab, `${CHOSEN} !== null && ${LATER} !== undefined`);
  return tab;
};

/** The first row of 언젠가 is taken by its handle to the point and held there (not let go): `stay` more ms. */
const holdOver = async (tab: Tab, over: string, stay = 0): Promise<{ x: number; y: number }> => {
  const from = await centre(
    tab,
    `document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]")`,
  );
  const to = await centre(tab, over, false);
  await hold(tab, from, to);
  if (stay > 0) await wait(stay);
  return to;
};

describe("a row of 언젠가 carried over a day of the month (QA 2026.12.01-5 P2-1)", () => {
  test("(QA5 P2-1) a day only passed over is outlined with a dashed line and is not made the chosen day", async () => {
    const tab = await openPlace();
    const chosen = await tab.evaluate<string>(`${CHOSEN}.dataset.placeDay`);
    const target = await tab.evaluate<string>(`${LATER}.dataset.placeDay`);
    await holdOver(tab, LATER);
    const over = await look(tab, `document.querySelector("[data-drop-over]")`);
    expect(over.over).toBe(true);
    expect(over.label).not.toContain("고른 날");
    expect(over.current).toBe(false);
    expect(over.style).toBe("dashed");
    expect(Number.parseFloat(over.width)).toBe(2);
    expect(await tab.evaluate<string>(`${CHOSEN}.dataset.placeDay`)).toBe(chosen);
    expect(
      await tab.evaluate<string>(`document.querySelector("[data-drop-over]").dataset.placeDay`),
    ).toBe(target);
    await tab.close();
  }, 120_000);

  test("(QA5 P2-1) a day it stays over for 600ms becomes the chosen day, and its dashed line stands inside the solid one and does not lie on it", async () => {
    const tab = await openPlace();
    const target = await tab.evaluate<string>(`${LATER}.dataset.placeDay`);
    await holdOver(tab, LATER, 900);
    await untilTrue(tab, `${CHOSEN}?.dataset.placeDay === ${JSON.stringify(target)}`);
    const over = await look(tab, `document.querySelector("[data-drop-over]")`);
    expect(over.current).toBe(true);
    expect(over.style).toBe("dashed");
    expect(shadowReach(over.shadow)).toBe(2);
    /* the band the outline covers inside the cell's edge starts where the solid line ends */
    expect(-Number.parseFloat(over.offset) - Number.parseFloat(over.width)).toBeGreaterThanOrEqual(
      shadowReach(over.shadow),
    );
    await tab.close();
  }, 120_000);

  test("(QA5 P2-1) let go on a day before 600ms, the row is put there and the chosen day is the one it was", async () => {
    const tab = await openPlace();
    const chosen = await tab.evaluate<string>(`${CHOSEN}.dataset.placeDay`);
    const before = await tab.evaluate<number>(
      `document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]").length`,
    );
    const to = await holdOver(tab, LATER);
    await tab.touch("touchEnd", to.x, to.y);
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]").length === ${before - 1} && document.querySelector("[data-drop-over]") === null`,
    );
    expect(await tab.evaluate<string>(`${CHOSEN}.dataset.placeDay`)).toBe(chosen);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.53: Esc while a row is carried by the mouse (C-3)", () => {
  test("schedule.list-order.53: a row of 언젠가 carried by the mouse over the hours and Esc pressed goes back to its place, and let go there nothing is put", async () => {
    const tab = await openPlace();
    const rows = `[...document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]")].map((row) => row.dataset.name)`;
    const before = await tab.evaluate<ReadonlyArray<string>>(rows);
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]")`,
    );
    const to = await centre(
      tab,
      `document.querySelector("[data-slot=place-pane] [data-slot=day-scroll]")`,
      false,
    );
    await tab.mouse("mousePressed", from.x, from.y);
    for (let step = 1; step <= 20; step += 1) {
      await tab.mouse(
        "mouseMoved",
        from.x + ((to.x - from.x) * step) / 20,
        from.y + ((to.y - from.y) * step) / 20,
      );
      await wait(24);
    }
    await untilTrue(tab, `document.querySelector("[data-slot=drop-ghost]") !== null`);
    await tab.key("Escape");
    await wait(600);
    /* the carry is over: no outline, no row under the pointer, and the row is back in the list */
    expect(
      await tab.evaluate<boolean>(
        `document.querySelector("[data-slot=drop-ghost]") === null && document.querySelector("[data-slot=carried-row]") === null && document.querySelector("[data-slot=someday-rows] [data-out]") === null`,
      ),
    ).toBe(true);
    await tab.mouse("mouseMoved", to.x, to.y + 20);
    await tab.mouse("mouseReleased", to.x, to.y + 20);
    await wait(1200);
    expect(await tab.evaluate<boolean>(`document.body.innerText.includes("놓았어요")`)).toBe(false);
    expect(await tab.evaluate<ReadonlyArray<string>>(rows)).toEqual(before);
    expect(await tab.evaluate<string>("location.pathname")).toBe("/someday");
    await tab.close();
  }, 120_000);
});
