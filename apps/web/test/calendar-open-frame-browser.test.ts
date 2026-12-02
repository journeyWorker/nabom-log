/**
 * The calendar while the app opens slowly, in a real Chrome over the mock server (`support/day-lab.ts`), its every answer
 * held 1.5s (`?mock=slow`, as the design review's throttled network of 2026.12.02-7 held them): the frame drawn while the
 * person is read is in the places the calendar will put things, the column of the day beside it included from 840px, so
 * the weeks keep their width and place when the answers come (D40, J-1). jsdom has no layout: the boxes are asked here.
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

interface Sample {
  readonly t: number;
  readonly left: number;
  readonly width: number;
}

/** The box of the month's weeks at each frame, from the first frame of the reloaded page until 4s after the weeks are first there. */
const WATCH = `new Promise((done) => {
  const out = [];
  const start = performance.now();
  let first;
  const look = () => {
    const grid = document.querySelector("[role=group][aria-label$='캘린더']");
    if (grid !== null) {
      const box = grid.getBoundingClientRect();
      first ??= performance.now();
      out.push({ t: Math.round(performance.now() - start), left: Math.round(box.left), width: Math.round(box.width) });
    }
    if (first !== undefined && performance.now() - first > 4000) return done(out);
    if (performance.now() - start > 20000) return done(out);
    requestAnimationFrame(look);
  };
  look();
})`;

describe("app.calendar.36: the calendar keeps its width and place while the app opens", () => {
  for (const [width, height, beside] of [
    [1440, 900, true],
    [700, 900, false],
  ] as const)
    test(`app.calendar.36: at ${width}×${height} the weeks drawn while the answers are held are where the calendar puts them${beside ? ", the day's column beside them held from the first frame" : ""}`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      // a first visit: the device then knows who is signed in, and the next opening draws the calendar's own frame
      const tab = await lab.openCalendar(width, height);
      const settled = await tab.evaluate<{ left: number; width: number }>(
        `(() => { const box = document.querySelector("[role=group][aria-label$='캘린더']").getBoundingClientRect(); return { left: Math.round(box.left), width: Math.round(box.width) }; })()`,
      );
      await tab.evaluate("localStorage.setItem('nabom.mock.scenario', 'slow')");
      await tab.reload();
      const samples = await tab.evaluate<ReadonlyArray<Sample>>(WATCH);
      await tab.evaluate("localStorage.setItem('nabom.mock.scenario', 'default')");
      expect(samples.length).toBeGreaterThan(30);
      const moved = samples.filter(
        (sample) =>
          Math.abs(sample.left - settled.left) > 1 || Math.abs(sample.width - settled.width) > 1,
      );
      expect(moved, `settled at ${JSON.stringify(settled)}`).toEqual([]);
    }, 120_000);
});
