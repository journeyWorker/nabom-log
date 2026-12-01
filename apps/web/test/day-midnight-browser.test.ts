/**
 * The minutes around midnight on the day's axis, in a real Chrome at the width of a phone (QA 2026-11-30 P3-4): the pill of
 * now (`지금`, at the right end of the line) never covers the name of the next day (`12/1 화`), which stands at the left on
 * the midnight line.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { openDayLab, SHOWS_TIMETABLE, type DayLab } from "./support/day-lab.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const READ = `(() => {
  const box = (element) => { const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }; };
  const turn = document.querySelector("[data-slot=day-turn]");
  turn.scrollIntoView({ block: "center" });
  return { turn: box(turn), pill: box(document.querySelector("[data-slot=now-pill]").firstElementChild) };
})()`;

/** The two boxes share no point. */
const apart = (a: Box, b: Box): boolean =>
  a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

for (const clock of ["23:50", "23:59", "00:05"]) {
  test(`at ${clock} the pill of now is not over the name of the next day`, async () => {
    const offset = Date.parse(`2026-11-30T${clock}:00+09:00`) - Date.now();
    const tab = await lab.openWhen(
      "/day",
      412,
      731,
      "document.querySelector('[data-slot=now-pill]') !== null && document.querySelector('[data-slot=day-turn]') !== null",
      `${SHOWS_TIMETABLE}${clockShim(offset)}`,
    );
    // the scroll that opens the axis has come to rest before the boxes are read
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const read = await tab.evaluate<{ turn: Box; pill: Box }>(READ);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const again = await tab.evaluate<{ turn: Box; pill: Box }>(READ);
    expect(apart(again.turn, again.pill), JSON.stringify({ read, again })).toBe(true);
  }, 180_000);
}
