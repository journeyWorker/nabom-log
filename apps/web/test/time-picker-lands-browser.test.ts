/**
 * A column of the time picker stands at the line that was pressed, on a phone whose main thread is late too
 * (`support/day-lab.ts`, a real Chrome), and takes no line it only passes (issue 158), nor one a finger still on it only
 * rests at. The lateness is made as in `calendar-steps-land-browser.test.ts`: here, not hoped for.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const COLUMN = `document.querySelector("[role=listbox]")`;

/** Resolves once the column has been still for a second: longer than its move and than the wait before a line is taken. */
const AT_REST = `new Promise((done) => {
  const column = ${COLUMN};
  let last = column.scrollTop;
  let since = performance.now();
  const look = () => {
    if (column.scrollTop !== last) { last = column.scrollTop; since = performance.now(); }
    if (performance.now() - since > 1000) done(true);
    else setTimeout(look, 20);
  };
  look();
})`;

/** From here on every line that becomes the chosen one is kept in `window.said`, in the order they came. */
const KEEP_CHOSEN = `(() => {
  const column = ${COLUMN};
  const chosen = () => column.querySelector("[aria-selected=true]").textContent;
  window.said = [];
  new MutationObserver(() => { if (chosen() !== window.said.at(-1)) window.said.push(chosen()); })
    .observe(column, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
})()`;

const said = (tab: Tab): Promise<ReadonlyArray<string>> => tab.evaluate("window.said");
const scrolled = (tab: Tab): Promise<number> => tab.evaluate(`${COLUMN}.scrollTop`);

/** The start of the day: one column of twelve hours, and nothing is written until it is saved. At rest, with what it chooses kept. */
const openColumn = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    "/settings/day-start",
    384,
    778,
    `${COLUMN}?.querySelector("[aria-selected=true]") != null`,
  );
  // the browser scrolls off the main thread only from 1.5 device pixels
  await tab.viewport(384, 778, 2.625);
  await tab.evaluate(AT_REST);
  await tab.evaluate(KEEP_CHOSEN);
  return tab;
};

test("a line pressed far from the chosen one on a late main thread is the only one chosen, and the column stands at it", async () => {
  const tab = await openColumn();
  /*
   * From here on, once the column has moved by 60px, a long task keeps the main thread for 400ms, and the timers that came
   * due meanwhile run before the next frame tells the page how far it has scrolled.
   */
  const pressed = await tab.evaluate<{ readonly index: number; readonly label: string }>(`(() => {
    const set = window.setTimeout.bind(window);
    const clear = window.clearTimeout.bind(window);
    const waiting = new Map();
    window.setTimeout = (run, ms = 0, ...args) => {
      const go = () => { waiting.delete(id); run(...args); };
      const id = set(go, ms);
      waiting.set(id, { at: performance.now() + ms, go });
      return id;
    };
    window.clearTimeout = (id) => { waiting.delete(id); clear(id); };
    const task = new MessageChannel();
    task.port1.onmessage = () => {
      const until = performance.now() + 400;
      while (performance.now() < until);
      for (const [id, timer] of [...waiting].sort((a, b) => a[1].at - b[1].at))
        if (timer.at <= until && waiting.has(id)) { clear(id); timer.go(); }
    };
    const column = ${COLUMN};
    const lines = [...column.querySelectorAll("[role=option]")];
    const from = column.scrollTop;
    let kept = false;
    column.addEventListener("scroll", () => {
      if (kept || Math.abs(column.scrollTop - from) < 60) return;
      kept = true;
      requestAnimationFrame(() => task.port2.postMessage(undefined));
    });
    const index = lines.findIndex((line) => line.getAttribute("aria-selected") === "true") < lines.length / 2 ? lines.length - 1 : 0;
    lines[index].click();
    return { index, label: lines[index].textContent };
  })()`);
  await tab.evaluate(AT_REST);
  expect(await said(tab)).toEqual([pressed.label]);
  // a line is a whole number of device pixels away only by chance at this scale
  expect(Math.abs((await scrolled(tab)) - pressed.index * 44)).toBeLessThan(1);
  await tab.close();
}, 120_000);

test("a finger that drags the column and rests on it chooses nothing and is not pulled, drags on, and the line is taken once it is lifted", async () => {
  const tab = await openColumn();
  const at = await tab.evaluate<{ readonly x: number; readonly y: number }>(
    `(() => { const box = ${COLUMN}.getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }; })()`,
  );
  const from = await scrolled(tab);
  // toward the end of the hours that has more room: a finger that goes up (-1) rolls to later ones
  const way = from < 5.5 * 44 ? -1 : 1;
  const drag = async (...by: ReadonlyArray<number>): Promise<void> => {
    for (const each of by) await tab.touch("touchMove", at.x, at.y + way * each);
    // the finger rests where it is, far longer than the wait before a line is taken
    await tab.evaluate(AT_REST);
  };
  await tab.touch("touchStart", at.x, at.y);
  await drag(20, 40, 60, 80, 100);
  const rested = await scrolled(tab);
  expect(Math.abs(rested - from), "the finger rolled the column").toBeGreaterThan(44);
  expect(await said(tab)).toEqual([]);
  await drag(120, 140, 160);
  expect(Math.abs((await scrolled(tab)) - rested), "and rolls it on").toBeGreaterThan(30);
  expect(await said(tab)).toEqual([]);
  await tab.touch("touchEnd", at.x, at.y + way * 160);
  await tab.evaluate(AT_REST);
  const [label, index] = await tab.evaluate<readonly [string, number]>(
    `(() => { const lines = [...${COLUMN}.querySelectorAll("[role=option]")]; const index = lines.findIndex((line) => line.getAttribute("aria-selected") === "true"); return [lines[index].textContent, index]; })()`,
  );
  expect(await said(tab)).toEqual([label]);
  expect(Math.abs((await scrolled(tab)) - index * 44)).toBeLessThan(1);
  await tab.close();
}, 120_000);
