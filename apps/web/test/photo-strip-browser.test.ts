/**
 * The strip that says a photo did not get on the day, in a real Chrome at the width of a phone (QA 2026-11-30 P2-1, P2-2):
 * it opens under the photos and closes again in about 200ms, and the diary under it moves with it frame by frame (D40),
 * never a jump of its whole height in one frame; a photo this device cannot open has `닫기` and no `다시 해보기`.
 */
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

/** Where the diary's field is at each frame from `begin` to `end`, as `[ms, top]`. */
const SAMPLER = `window.__s = { rows: [], on: false };
  const loop = () => { if (!window.__s.on) return; const field = document.querySelector("textarea"); window.__s.rows.push([performance.now(), field === null ? null : field.getBoundingClientRect().top]); requestAnimationFrame(loop); };
  window.__begin = () => { window.__s.rows = []; window.__s.on = true; requestAnimationFrame(loop); };
  window.__end = () => { window.__s.on = false; return window.__s.rows; };`;

/** What a file chooser gets when a person picks a file the browser cannot open (bytes that are no picture). */
const PICK_UNREADABLE = `(() => { const input = document.querySelector('input[type=file][multiple]'); const picked = new DataTransfer(); picked.items.add(new File([new Uint8Array(3000).map((_, at) => at % 251)], "a.heic", { type: "image/heic" })); input.files = picked.files; input.dispatchEvent(new Event("change", { bubbles: true })); })()`;

interface Moved {
  readonly by: number;
  readonly frames: number;
  readonly ms: number;
  readonly step: number;
}

/** How far the field went between the first and the last frame it moved, over how many frames, and the biggest step of one frame. */
const movedIn = (rows: ReadonlyArray<readonly [number, number | null]>): Moved => {
  const steps: Array<{ at: number; by: number }> = [];
  for (const [index, [at, top]] of rows.entries()) {
    const before = rows[index - 1]?.[1];
    if (top !== null && before !== undefined && before !== null && top !== before)
      steps.push({ at, by: top - before });
  }
  const first = steps[0];
  const last = steps.at(-1);
  return {
    by: steps.reduce((sum, step) => sum + step.by, 0),
    frames: steps.length,
    ms: first === undefined || last === undefined ? 0 : last.at - first.at + 17,
    step: Math.max(0, ...steps.map((step) => Math.abs(step.by))),
  };
};

const diaryStep = async (tab: Tab): Promise<void> => {
  await tab.evaluate(
    `(() => { const press = document.querySelector("[data-slot=day-card] button[aria-label*='일기']") ?? document.querySelector("[data-slot=day-card] button[aria-label*='사진']"); press.click(); })()`,
  );
  await untilTrue(tab, "document.querySelector('textarea') !== null");
  await new Promise((resolve) => setTimeout(resolve, 800));
  await tab.evaluate(SAMPLER);
};

test("the strip of a photo that cannot be opened opens and closes under the photos in 200ms, with the diary going with it frame by frame, and has 닫기 alone", async () => {
  const yesterday = addDays(todayOf(), -1);
  const tab = await lab.openWhen(
    `/day/${yesterday}/review`,
    412,
    731,
    "document.querySelector('[data-slot=day-card]') !== null",
  );
  await diaryStep(tab);

  await tab.evaluate("window.__begin()");
  await tab.evaluate(PICK_UNREADABLE);
  await untilTrue(tab, "document.querySelector('[data-slot=alert]') !== null", 30_000);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const opened = movedIn(await tab.evaluate("window.__end()"));
  expect(opened.by).toBeGreaterThan(40);
  expect(opened.frames).toBeGreaterThanOrEqual(8);
  expect(opened.ms).toBeGreaterThanOrEqual(150);
  expect(opened.ms).toBeLessThanOrEqual(320);
  // no frame carries more than a fifth of the way
  expect(opened.step).toBeLessThan(opened.by / 5);
  expect(
    await tab.evaluate<ReadonlyArray<string>>(
      "[...document.querySelectorAll('[data-slot=alert] button')].map((button) => button.textContent.trim())",
    ),
  ).toEqual(["닫기"]);

  await tab.evaluate("window.__begin()");
  await tab.evaluate(
    "[...document.querySelectorAll('[data-slot=alert] button')].find((button) => button.textContent.trim() === '닫기').click()",
  );
  await new Promise((resolve) => setTimeout(resolve, 700));
  const closed = movedIn(await tab.evaluate("window.__end()"));
  expect(closed.by).toBeLessThan(-40);
  expect(closed.frames).toBeGreaterThanOrEqual(8);
  expect(closed.ms).toBeLessThanOrEqual(320);
  expect(closed.step).toBeLessThan(Math.abs(closed.by) / 5);
  expect(await tab.evaluate<boolean>("document.querySelector('[data-slot=alert]') !== null")).toBe(
    false,
  );
}, 180_000);
