/**
 * The days that are coming, as the card of the 할 일 tab (412px) has them and as its sheet `다가오는 날 모두 보기` has them,
 * in a real Chrome over the mock server: one line shape (the same element tree, the same words, the same face), and no
 * timeline of a rail and rings in the sheet (design critic C-7, release 2026.12.01-5).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { keep, wait } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const OPEN_ALL = `document.querySelector("[data-slot=upcoming-rows] ~ ul [aria-haspopup=dialog]")`;

/** What a row is, without its words: the elements under it in order (tag and slot), and what it says and how it is faced. */
const LOOK = `(row) => ({ shape: [...row.querySelectorAll("*")].map((each) => each.tagName + (each.dataset.slot ? "[" + each.dataset.slot + "]" : "")).join(">"), says: row.querySelector("[data-slot=item]")?.textContent ?? "", pill: getComputedStyle(row.querySelector("[data-slot=item] [data-slot=badge]") ?? row).backgroundColor, rail: [...row.querySelectorAll("*")].filter((each) => getComputedStyle(each).position === "absolute" && each.getBoundingClientRect().width <= 2.5 && each.getBoundingClientRect().height > 8).length })`;

interface Look {
  readonly shape: string;
  readonly says: string;
  readonly pill: string;
  readonly rail: number;
}

describe("the days that are coming: the card and its sheet (C-7)", () => {
  test("a line of the sheet is the line of the card (the same elements, words and face), and the sheet has no rail and rings (C-7)", async () => {
    const tab = await lab!.openWhen(
      "/someday",
      412,
      900,
      `document.querySelectorAll("[data-slot=upcoming-rows] > [data-slot=reorder-row]").length === 3 && ${OPEN_ALL} !== null`,
    );
    const card = await tab.evaluate<ReadonlyArray<Look & { name: string }>>(
      `(() => { const look = ${LOOK}; return [...document.querySelectorAll("[data-slot=upcoming-rows] > [data-slot=reorder-row]")].map((row) => ({ name: row.dataset.name, ...look(row) })); })()`,
    );
    await tab.evaluate(`${OPEN_ALL}.click()`);
    await untilTrue(
      tab,
      `document.querySelector("[role=dialog] [data-slot=reorder-row]") !== null`,
    );
    await wait(600);
    await keep(tab, "todo-upcoming-sheet-412");
    const sheet = await tab.evaluate<ReadonlyArray<Look & { name: string }>>(
      `(() => { const look = ${LOOK}; return [...document.querySelectorAll("[role=dialog] [data-slot=reorder-row]")].map((row) => ({ name: row.dataset.name, ...look(row) })); })()`,
    );
    expect(sheet.length).toBeGreaterThanOrEqual(card.length);
    for (const line of card) {
      const same = sheet.find((each) => each.name === line.name);
      expect(same, line.name).toBeDefined();
      expect(same?.shape).toBe(line.shape);
      expect(same?.says).toBe(line.says);
      expect(same?.pill).toBe(line.pill);
    }
    expect(sheet.reduce((sum, line) => sum + line.rail, 0)).toBe(0);
    await tab.close();
  }, 120_000);

  test("the sheet the calendar's head opens has the same lines: each an item with its D-n pill at the end, no rail and rings (C-7)", async () => {
    const tab = await lab!.openWhen(
      "/calendar",
      412,
      900,
      `document.querySelector("button[aria-label^='다가오는 날']") !== null`,
    );
    await tab.evaluate(`document.querySelector("button[aria-label^='다가오는 날']").click()`);
    await untilTrue(
      tab,
      `document.querySelector("[role=dialog] [data-slot=reorder-row]") !== null`,
    );
    await wait(600);
    await keep(tab, "calendar-upcoming-sheet-412");
    const sheet = await tab.evaluate<ReadonlyArray<Look>>(
      `(() => { const look = ${LOOK}; return [...document.querySelectorAll("[role=dialog] [data-slot=reorder-row]")].map(look); })()`,
    );
    expect(sheet.length).toBeGreaterThan(0);
    for (const line of sheet) {
      expect(line.shape).toContain("[item]");
      expect(line.shape).toContain("[badge]");
      expect(line.rail).toBe(0);
    }
    await tab.close();
  }, 120_000);
});
