/**
 * A column of the time picker stands at the line that was pressed, on a phone whose main thread is late too
 * (`support/day-lab.ts`, a real Chrome), and takes no line it only passes (issue 158). The lateness is made as in
 * `calendar-steps-land-browser.test.ts`: here, not hoped for.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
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

test("a line pressed far from the chosen one on a late main thread is the only one chosen, and the column stands at it", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  // the start of the day: one column of twelve hours, and nothing is written until it is saved
  const tab = await lab.openWhen(
    "/settings/day-start",
    384,
    778,
    `${COLUMN}?.querySelector("[aria-selected=true]") != null`,
  );
  // the browser scrolls off the main thread only from 1.5 device pixels
  await tab.viewport(384, 778, 2.625);
  await tab.evaluate(AT_REST);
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
    const chosen = () => column.querySelector("[aria-selected=true]").textContent;
    window.said = [];
    new MutationObserver(() => { if (chosen() !== window.said.at(-1)) window.said.push(chosen()); })
      .observe(column, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] });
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
  expect(await tab.evaluate<ReadonlyArray<string>>("window.said")).toEqual([pressed.label]);
  // a line is a whole number of device pixels away only by chance at this scale
  const off = `Math.abs(${COLUMN}.scrollTop - ${pressed.index * 44})`;
  expect(await tab.evaluate<number>(off)).toBeLessThan(1);
  await tab.close();
}, 120_000);
