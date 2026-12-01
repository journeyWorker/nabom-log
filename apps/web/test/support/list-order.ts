/**
 * What the tests of the lists put in order do with a real Chrome (`list-order-browser`, `list-order-qa-browser`): a finger
 * at a real pace, where an element is, the rows of a list, and a picture kept for the review (`NABOM_CAPTURES`).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Tab } from "./browser.ts";

/** A real finger's pace: motion reads the drag from real pointer events and real frames, which fake timers cannot give. */
export const wait = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

export const keep = async (tab: Tab, name: string): Promise<void> => {
  const folder = process.env["NABOM_CAPTURES"];
  if (folder === undefined || folder === "") return;
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.png`), await tab.screenshot());
};

export type Box = { readonly x: number; readonly y: number };

/** The page has come to rest: the scroll that places the day (or the hours) moves nothing any more. */
export const rest = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `new Promise((done) => { const scroller = document.querySelector('[data-slot=day-scroll]') ?? document.scrollingElement; let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
  );

/** The centre of the element the expression finds; `scroll`: it is first scrolled into the middle of the screen. */
export const centre = async (tab: Tab, find: string, scroll = true): Promise<Box> => {
  await rest(tab);
  if (scroll) await tab.evaluate(`${find}.scrollIntoView({ block: "center" })`);
  await rest(tab);
  return tab.evaluate<Box>(
    `(() => { const box = ${find}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
  );
};

/** A finger takes the point `from`, goes to `to` in small steps, stays, and is lifted. */
export const carry = async (tab: Tab, from: Box, to: Box): Promise<void> => {
  await tab.touch("touchStart", from.x, from.y);
  await wait(80);
  for (let step = 1; step <= 30; step += 1) {
    await tab.touch(
      "touchMove",
      from.x + ((to.x - from.x) * step) / 30,
      from.y + ((to.y - from.y) * step) / 30,
    );
    await wait(32);
  }
  await wait(250);
  await tab.touch("touchEnd", to.x, to.y);
  await wait(500);
};

/** A finger takes the point `from` and goes to `to` in small steps, and stays there: it is not lifted. */
export const hold = async (tab: Tab, from: Box, to: Box): Promise<void> => {
  await tab.touch("touchStart", from.x, from.y);
  await wait(60);
  for (let step = 1; step <= 20; step += 1) {
    await tab.touch(
      "touchMove",
      from.x + ((to.x - from.x) * step) / 20,
      from.y + ((to.y - from.y) * step) / 20,
    );
    await wait(24);
  }
  await wait(300);
};

/** The box of what the expression finds, in the window's pixels. */
export const boxOf = (tab: Tab, find: string) =>
  tab.evaluate<{ top: number; bottom: number; left: number; right: number } | null>(
    `(() => { const box = ${find}?.getBoundingClientRect(); return box === undefined ? null : { top: box.top, bottom: box.bottom, left: box.left, right: box.right }; })()`,
  );

/** The titles of the rows of a list, in the order they stand. */
export const titles = (tab: Tab, slot: string): Promise<ReadonlyArray<string>> =>
  tab.evaluate<ReadonlyArray<string>>(
    `[...document.querySelectorAll("[data-slot=${slot}] > [data-slot=reorder-row]")].map((row) => row.dataset.name)`,
  );

/** The day is drawn: its rows, in the day's order (the scroll is shown once the order is read). */
export const LIST_READY =
  "document.querySelectorAll('[data-slot=list-rows] [data-slot=row-grip]').length >= 3 && document.querySelector('[data-slot=day-scroll]')?.getAttribute('aria-busy') === 'false'";
