/**
 * The head of the look back on a phone, in a real Chrome over the mock server (`support/day-lab.ts`): the date, the step's
 * name and its number (`12/31 · 사진 & 일기 · 3/4`, app.design.53) stand on one line at 384 and 390px at every step, the
 * longest date and the longest name of a step included, and the number never stands alone on a line of its own (design
 * review of 2026.12.02-7 J-4, QA P3-4). jsdom has no layout: the lines are asked here.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const PAGE = "[data-scroll-restoration-id=page]";

/** The head's words and the lines they stand on (the tops of the boxes of its text). */
const HEAD = `(() => {
  const title = document.querySelector("${PAGE} h1");
  const range = document.createRange();
  range.selectNodeContents(title);
  const tops = new Set([...range.getClientRects()].filter((box) => box.width > 0).map((box) => Math.round(box.top)));
  return { text: title.textContent, lines: tops.size };
})()`;

const press = (tab: Tab, name: string): Promise<unknown> =>
  tab.evaluate(
    `[...document.querySelectorAll("${PAGE} button")].find((button) => button.textContent === ${JSON.stringify(name)}).click()`,
  );

const headSays = (tab: Tab, step: string): Promise<boolean> =>
  untilTrue(
    tab,
    `document.querySelector("${PAGE} h1")?.textContent.includes(${JSON.stringify(` · ${step} · `)}) === true`,
  );

describe("app.review.12: the head of the look back is one line on a phone", () => {
  for (const [width, height] of [
    [384, 854],
    [390, 844],
  ] as const)
    test(`app.review.12: at ${width}×${height} the date, the step and its number stand on one line at every step of 12월 31일`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const tab = await lab.open(width, height);
      // the widest date there is: two figures of the month and two of the day, a day with nothing stuck (it begins at the emotion)
      const day = `${Number((await todayIn(tab)).slice(0, 4)) - 1}-12-31`;
      await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
      const seen: Array<{ text: string; lines: number }> = [];
      await headSays(tab, m.record_step_name_mood());
      seen.push(await tab.evaluate(HEAD));
      await press(tab, m.record_choose());
      await headSays(tab, m.record_step_name_line());
      seen.push(await tab.evaluate(HEAD));
      await press(tab, m.record_next());
      await headSays(tab, m.record_step_name_diary());
      seen.push(await tab.evaluate(HEAD));
      await press(tab, m.record_next());
      await headSays(tab, m.record_step_name_card());
      seen.push(await tab.evaluate(HEAD));
      expect(seen.filter((head) => head.lines !== 1)).toEqual([]);
    }, 120_000);
});
