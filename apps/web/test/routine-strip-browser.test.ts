/**
 * The line of routines over the day in a real Chrome: `루틴 쉬기` is the last of the scrolling line, after the last circle,
 * so the circles have the whole width, and the end of the line fades only when it holds more than it shows.
 */
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, SHOWS_TIMETABLE, type DayLab } from "./support/day-lab.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeEach(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.quit();
});

/** The next Tuesday at noon: the seeded routines of that day are four circles (책 읽기, 스트레칭, 물 마시기, 명상) and `루틴 쉬기`. */
const tuesday = (): number => {
  const at = new Date();
  at.setHours(12, 0, 0, 0);
  at.setDate(at.getDate() + ((2 - at.getDay() + 7) % 7 || 7));
  return at.getTime() - Date.now();
};

const REST = `[...document.querySelectorAll("button")].find((each) => each.textContent.trim() === "루틴 쉬기")`;

type Look = {
  inside: boolean;
  fits: boolean;
  masked: boolean;
  circles: number;
  lastRight: number;
  listRight: number;
  restLeft: number;
};

describe("the routine line over the day", () => {
  for (const [name, path, width, height] of [
    ["390", "/day", 390, 844],
    ["1440", "/calendar", 1440, 900],
  ] as const)
    test(`루틴 쉬기 comes after the last circle and the circles are all in view at ${name} (C-4)`, async () => {
      const tab = await lab!.openWhen(
        path,
        width,
        height,
        `${REST} !== undefined`,
        `${SHOWS_TIMETABLE}${clockShim(tuesday())}`,
      );
      const seen = await tab.evaluate<Look>(
        `(() => { const rest = ${REST}; const list = rest.closest("ul"); if (list === null) return { inside: false, fits: false, masked: false, circles: 0, lastRight: 0, listRight: 0, restLeft: 0 }; const marks = [...list.children].filter((each) => !each.contains(rest)); const last = marks.at(-1).getBoundingClientRect(); const mask = getComputedStyle(list).maskImage; return { inside: true, fits: list.scrollWidth <= list.clientWidth, masked: mask !== "none", circles: marks.length, lastRight: last.right, listRight: list.getBoundingClientRect().right, restLeft: rest.getBoundingClientRect().left }; })()`,
      );
      expect(seen.inside).toBe(true);
      expect(seen.circles).toBeGreaterThanOrEqual(4);
      expect(seen.restLeft).toBeGreaterThanOrEqual(seen.lastRight);
      /* the circles are whole in the line (the fade at its end covers a little of the last one's empty margin, not its circle) */
      expect(seen.lastRight).toBeLessThanOrEqual(seen.listRight);
      /* a line that holds more than it shows fades at its end, and a line that fits does not */
      expect(seen.masked).toBe(!seen.fits);
      await tab.close();
    }, 120_000);
});
