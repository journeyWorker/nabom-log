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

test("app.review.20: device back steps through a reopened review before closing it", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.open(384, 854);
  const day = await todayIn(tab);
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}`);
  const opener = '[data-opener="face-spot"]';
  /* the date line scrolls with the hours on a phone and is seen once the day is in its place */
  await untilTrue(
    tab,
    `(() => { const door = document.querySelector(${JSON.stringify(opener)}); return door !== null && getComputedStyle(door).visibility === "visible"; })()`,
  );
  const door = await tab.evaluate<{ x: number; y: number }>(`(() => {
    const box = document.querySelector(${JSON.stringify(opener)}).getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  await tab.click(door.x, door.y);
  await headSays(tab, m.record_step_name_card());
  for (const step of [
    m.record_step_name_diary(),
    m.record_step_name_line(),
    m.record_step_name_mood(),
    m.record_step_name_today(),
  ]) {
    await tab.back();
    await headSays(tab, step);
  }
  await tab.back();
  await untilTrue(tab, `location.pathname === ${JSON.stringify(`/day/${day}`)}`);
}, 120_000);

describe("app.review.12: the head of the look back is one line on a phone", () => {
  for (const [width, height] of [
    [384, 854],
    [390, 844],
  ] as const)
    test(`app.review.12: at ${width}×${height} the date, the step and its number stand on one line at every step of 12월 31일`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      await lab.fresh();
      const tab = await lab.open(width, height);
      // the widest date there is: two figures of the month and two of the day, a day with nothing stuck (it begins at the emotion); two years back stays outside the seed window on Jan 1
      const day = `${Number((await todayIn(tab)).slice(0, 4)) - 2}-12-31`;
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

test("app.review.19: reloading the open review keeps its step, draft and way back", async () => {
  if (lab === undefined) throw new Error("the lab did not start");
  await lab.fresh();
  const tab = await lab.open(384, 854);
  const day = await todayIn(tab);
  await tab.goto(`${await tab.evaluate<string>("location.origin")}/day/${day}/review`);
  await headSays(tab, m.record_step_name_card());
  await tab.evaluate(`document.querySelector("[data-slot=day-card] button").click()`);
  await headSays(tab, m.record_step_name_mood());
  await press(tab, m.record_choose());
  await headSays(tab, m.record_step_name_line());
  const before = await tab.evaluate<{ text: string; lines: number }>(HEAD);
  expect(before.text).toContain("3/5");

  const field = `${PAGE} textarea, ${PAGE} input`;
  const draft = "접었다 펴도 남는 한 줄";
  await tab.viewport(859, 870);
  const oldDocument = await tab.evaluate<number>(`(() => {
    // This document will go away before it can commit the draft or the outbox write.
    for (const method of ['put', 'add']) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function (...args) {
        if (this.name === 'drafts' || this.name === 'outbox') throw new DOMException('Document closed', 'AbortError');
        return original.apply(this, args);
      };
    }
    document.querySelector(${JSON.stringify(field)}).focus();
    return performance.timeOrigin;
  })()`);
  await tab.type(draft);
  await tab.reload();
  await untilTrue(
    tab,
    `performance.timeOrigin !== ${oldDocument} && / · [1-5]\\/5$/.test(document.querySelector("${PAGE} h1")?.textContent)`,
  );
  expect((await tab.evaluate<{ text: string; lines: number }>(HEAD)).text).toBe(before.text);
  await untilTrue(
    tab,
    `document.querySelector(${JSON.stringify(field)})?.value === ${JSON.stringify(draft)}`,
  );

  const back = `document.querySelector('${PAGE} button[aria-label=${JSON.stringify(m.common_back())}]').click()`;
  await tab.evaluate(back);
  await headSays(tab, m.record_step_name_mood());
  await tab.evaluate(back);
  await headSays(tab, m.record_step_name_today());
}, 120_000);
