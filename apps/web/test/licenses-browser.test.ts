/**
 * The licences on the phone's width in a real Chrome: names, addresses and texts written for wide screens (a name of 43
 * letters, the 44,000 letters of the LGPL) stay inside 384px. jsdom has no layout.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

const LINES = `document.querySelectorAll("main li button")`;
/** The paper of the open text: what scrolls. */
const PAPER = `document.querySelector("[role=dialog] > div")`;

test("app.licenses.05: at 384px neither the list nor any licence's text is wider than the window", async () => {
  const tab = await lab.openWhen("/settings/licenses", 384, 778, `${LINES}.length > 0`);
  // against the width a scroll bar leaves
  const list = await tab.evaluate<{ readonly over: number; readonly room: number }>(
    `(() => { const { scrollWidth, clientWidth } = document.documentElement; return { over: scrollWidth - clientWidth, room: clientWidth - Math.max(...[...${LINES}].map((line) => line.getBoundingClientRect().right)) }; })()`,
  );
  expect(list.over).toBe(0);
  expect(list.room).toBeGreaterThanOrEqual(16);

  const count = await tab.evaluate<number>(`${LINES}.length`);
  for (let at = 0; at < count; at += 1) {
    await tab.evaluate(`${LINES}[${at}].click()`);
    await untilTrue(tab, `${PAPER} !== null`);
    // the packages of the same source, where the line has some
    await tab.evaluate(`${PAPER}.querySelector("[data-slot=accordion-trigger]")?.click()`);
    await untilTrue(
      tab,
      `${PAPER}.querySelector("[data-slot=accordion-item][data-state=closed]") === null`,
    );
    const paper = await tab.evaluate<{ readonly name: string; readonly over: number }>(
      `({ name: ${PAPER}.querySelector("h1").textContent, over: ${PAPER}.scrollWidth - ${PAPER}.clientWidth })`,
    );
    expect(paper.over, paper.name).toBe(0);
    await tab.evaluate(`${PAPER}.querySelector("[data-slot=app-bar] button").click()`);
    await untilTrue(tab, `${PAPER} === null`);
  }
}, 120_000);
