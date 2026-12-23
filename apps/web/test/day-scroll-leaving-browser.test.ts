/**
 * The face of a day that leaves, at every frame of its fade, in a real Chrome over the mock server: another day has another
 * head and is scrolled to its own place, and what the person was looking at fades out where it was.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, type DayLab } from "./support/day-lab.ts";
import {
  DAY,
  dayShown,
  dayWorld,
  openList,
  openTimetable,
  SCROLL,
  scrollTo,
  settled,
  TODAY,
  TOMORROW,
  VIEW,
} from "./support/day-scroll.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
beforeEach(() => {
  release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
});
afterEach(async () => {
  await lab?.fresh();
  release?.();
});
afterAll(async () => {
  await lab?.quit();
});

/**
 * Presses `press` and follows the face that was there and what is in it, frame by frame, until it is gone: how far anything
 * of it was seen from where it was, or how much wider or narrower (a title that breaks elsewhere moves the rows under it).
 * `then` is pressed two frames after, while it leaves.
 */
const leave = async (tab: Tab, press: string, then?: string): Promise<void> => {
  const seen = await tab.evaluate<ReadonlyArray<{ what: string; by: number }>>(
    `new Promise((done) => {
      const face = document.querySelector("[data-slot=day-scroll] :is([data-slot=day-list], [data-slot=time-axis])").closest("[data-fade-active]");
      const parts = [face, ...face.querySelectorAll("li, [data-key], [data-slot=time-block], [data-slot=follow], [data-slot=follow] label")].map((part) => ({ part, from: part.getBoundingClientRect() }));
      const far = () => parts.map(({ part, from }) => { const to = part.getBoundingClientRect(); return { what: (part.dataset.slot ?? part.tagName) + " " + part.textContent.slice(0, 12), by: Math.max(Math.abs(to.top - from.top), Math.abs(to.left - from.left), Math.abs(to.width - from.width)) }; }).toSorted((a, b) => b.by - a.by)[0];
      const at = [];
      const start = performance.now();
      ${press}.click();
      ${then === undefined ? "" : `requestAnimationFrame(() => requestAnimationFrame(() => ${then}.click()));`}
      const look = () => {
        if (face.isConnected && face.hasAttribute("data-fade-leaving")) at.push(far());
        if ((face.isConnected && face.hasAttribute("data-fade-leaving")) || performance.now() - start < 300) requestAnimationFrame(look);
        else done(at);
      };
      requestAnimationFrame(look);
    })`,
  );
  expect(seen.length, "the frames it is seen leaving").toBeGreaterThan(0);
  for (const { by } of seen) expect(by, JSON.stringify(seen)).toBeLessThan(1);
};

const AFTER = "2026-12-02";

describe("schedule.day-scroll.27: the face that leaves fades out where it was", () => {
  for (const [width, height] of [
    [384, 778],
    [617, 960],
    [859, 898],
  ] as const) {
    test(`schedule.day-scroll.27: at ${width}x${height} another day, the other view, and another day after it, from the top, the middle and the end of the list and from the hours`, async () => {
      const list = await openList(lab!, width, height, dayWorld());
      for (const top of [0, 150, 100_000]) {
        await scrollTo(list, top);
        await leave(list, DAY(TOMORROW));
        await dayShown(list, TOMORROW);
        await leave(list, DAY(TODAY));
        await dayShown(list, TODAY);
      }
      await scrollTo(list, 60);
      await leave(list, VIEW("시간표"));
      await settled(list);
      await leave(list, DAY(TOMORROW));
      await dayShown(list, TOMORROW);
      await leave(list, VIEW("목록"));
      await settled(list);
      await leave(list, DAY(TODAY));
      await dayShown(list, TODAY);
      await list.close();
      await lab!.fresh();
      const hours = await openTimetable(lab!, width, height, dayWorld());
      await leave(hours, DAY(TOMORROW));
      await dayShown(hours, TOMORROW);
      await hours.evaluate(`${SCROLL}.scrollTop = 100000`);
      await settled(hours);
      await leave(hours, DAY(TODAY));
      await dayShown(hours, TODAY);
      await hours.close();
    }, 180_000);
  }

  for (const [width, height] of [
    [384, 778],
    [617, 960],
  ] as const) {
    test(`schedule.day-scroll.27: at ${width}x${height} two days pressed one after the other, and the day that leaves pressed again`, async () => {
      const tab = await openList(lab!, width, height, dayWorld());
      await scrollTo(tab, 150);
      /* the day after is pressed while today still leaves: today stays where it was to its end */
      await leave(tab, DAY(TOMORROW), DAY(AFTER));
      await dayShown(tab, AFTER);
      await tab.evaluate(`${DAY(TODAY)}.click()`);
      await dayShown(tab, TODAY);
      await scrollTo(tab, 150);
      /* today is pressed again while it leaves: it is opened anew, in its slot and with nothing left of where it was held */
      await tab.evaluate(
        `new Promise((done) => { ${DAY(TOMORROW)}.click(); requestAnimationFrame(() => requestAnimationFrame(() => { ${DAY(TODAY)}.click(); done(true); })); })`,
      );
      await dayShown(tab, TODAY);
      const stands = await tab.evaluate(
        `(() => { const scroll = ${SCROLL}; const list = scroll.querySelectorAll("[data-slot=day-list]"); const face = list[0].closest("[data-fade-active]"); const slot = face.parentElement; const at = face.getBoundingClientRect(); const box = slot.getBoundingClientRect(); return { lists: list.length, scrolled: scroll.scrollTop, top: at.top - box.top, wider: at.width - box.width, taller: slot.parentElement.offsetHeight - face.offsetHeight, opacity: getComputedStyle(face).opacity }; })()`,
      );
      expect(stands).toEqual({ lists: 1, scrolled: 0, top: 0, wider: 0, taller: 0, opacity: "1" });
      await tab.close();
    }, 120_000);
  }
});
