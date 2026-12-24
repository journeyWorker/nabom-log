/**
 * What needs a layout of the day's memo: with the day's record read late the list is seen without waiting for it and nothing over
 * the memo moves, the hours under it are seen once it is there, the memo is as tall as its words, and the folded line of the hours keeps `보기` in one place whether its pen is there or not.
 */
import type { PlanItemState } from "@nabom/domain";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { newId } from "~/shared/lib/ids.ts";
import { seedState } from "../mocks/seed.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { ROWS_BOX } from "./support/day-scroll.ts";
import { holdPagesAt } from "./support/test-clock.ts";

const TODAY = "2026-12-22";
const NEXT = "2026-12-23";
const MEMO = "첫 줄\n둘째 줄\n셋째 줄";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab.quit();
});

const timed = (on: string): PlanItemState => {
  const id = newId("itm");
  return {
    id,
    title: "산책",
    category: "appointment",
    placement: { kind: "date", on },
    when: { kind: "timed", start: "16:00", end: "17:00" },
    outcome: "open",
    chainRoot: id,
    chainRootOn: on,
  } as PlanItemState;
};

/** The read of one day's record answers 1.5s late. */
const SLOW_RECORD = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : String(input), location.href); if (/\\/v1\\/days\\/[^/]+$/.test(url.pathname)) await new Promise((done) => setTimeout(done, 1500)); return real(input, init); }; })();`;

/** Each arrangement the day was seen in: where the head, its rows, the writing line, the memo and the hours stand, and whether the memo is read. */
const PLACES = `(() => { window.__places = []; const top = (element) => element === null ? null : Math.round(element.getBoundingClientRect().top * 10) / 10; const tick = () => { const box = document.querySelector("[data-slot=day-scroll]") === null ? null : ${ROWS_BOX}; if (box != null && getComputedStyle(box).visibility === "visible") { const memo = document.querySelector("[data-slot=day-memo]"); const seen = JSON.stringify([top(document.querySelector("[data-slot=day-over]")), [...document.querySelectorAll("[data-slot=list-rows] > li")].map(top), top(document.querySelector("input[aria-label='일정 추가']")), top(memo), top(document.querySelector("[data-slot=time-axis]")), memo?.querySelector("textarea") != null]); if (window.__places.at(-1) !== seen) window.__places.push(seen); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })();`;

const EXPAND =
  "[...document.querySelectorAll('[data-slot=band-line] button > span')].at(-1).getBoundingClientRect().left";
const PEN = "document.querySelector('[data-slot=band-line] [data-slot=memo-mark] svg') !== null";

test("record.memo.08: with the day's record read 1.5s late the list is seen before it and nothing over the memo moves as it comes, and the folded line's 보기 stands in one place with the pen and without", async () => {
  const state = seedState(TODAY);
  state.items = [timed(TODAY), timed(NEXT)] as never;
  state.series = [];
  state.record.photos = [];
  state.record.days = [{ day: TODAY, memo: MEMO }];
  const release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
  try {
    const tab = await lab.openWhen(
      "/day",
      384,
      778,
      "document.querySelector('[data-slot=day-memo] textarea')?.value.includes('셋째') === true",
      `if (sessionStorage.getItem('seeded') === null) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(state))}); } ${SLOW_RECORD} ${PLACES}`,
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const seen = (await tab.evaluate<ReadonlyArray<string>>("window.__places")).map(
      (each) => JSON.parse(each) as ReadonlyArray<unknown>,
    );
    expect(seen.map((each) => each.at(-1))).toEqual([false, true]);
    expect(seen[1]?.slice(0, -1)).toEqual(seen[0]?.slice(0, -1));
    // three lines of 24px and 12px over and under them: nothing of it is cut or scrolled inside
    expect(
      await tab.evaluate(
        "(() => { const text = document.querySelector('[data-slot=day-memo] textarea'); return [text.clientHeight, text.scrollHeight]; })()",
      ),
    ).toEqual([96, 96]);

    await tab.evaluate(
      "[...document.querySelectorAll('button, [role=radio]')].find((each) => each.textContent.trim() === '시간표').click()",
    );
    await untilTrue(tab, PEN);
    const withMemo = await tab.evaluate<number>(EXPAND);
    await tab.evaluate(
      `(() => { const days = [...document.querySelector('[role=group][aria-label="이번 주"]').children]; days[days.findIndex((day) => day.getAttribute("aria-current") === "date") + 1].click(); })()`,
    );
    await untilTrue(
      tab,
      `document.querySelector('main[aria-label*="23일"]') !== null && document.querySelector("[data-slot=day-scroll]").getAttribute("aria-busy") === "false" && !(${PEN})`,
    );
    expect(await tab.evaluate<number>(EXPAND)).toBe(withMemo);
    await tab.close();
  } finally {
    release();
  }
}, 120_000);

test("record.memo.09: in the timetable of a day with no plan at a time the hours stand under the memo, and with its record read 1.5s late they are seen once, in their place", async () => {
  const state = seedState(TODAY);
  state.items = [];
  state.series = [];
  state.record.photos = [];
  state.record.days = [{ day: TODAY, memo: MEMO }];
  const release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
  try {
    const tab = await lab.openWhen(
      "/day",
      384,
      778,
      "document.querySelector('[data-slot=day-memo] textarea')?.value.includes('셋째') === true",
      `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "timetable" }, version: 1 })); if (sessionStorage.getItem('seeded') === null) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(state))}); } ${SLOW_RECORD} ${PLACES}`,
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const seen = (await tab.evaluate<ReadonlyArray<string>>("window.__places")).map(
      (each) => JSON.parse(each) as ReadonlyArray<unknown>,
    );
    expect(seen.map((each) => each.at(-1))).toEqual([true]);
    expect(seen[0]?.at(-2)).toBeGreaterThan(seen[0]?.at(-3) as number);
    await tab.close();
  } finally {
    release();
  }
}, 120_000);

test("record.memo.13: a syllable put together in the middle of a full memo goes in no further than there is room, and neither the words after it nor the caret are moved by it", async () => {
  // the device keeps the day as the test before read it, and the clock stands still, so it would not be read again
  await lab.fresh();
  const state = seedState(TODAY);
  const full = `${"가운데 글 ".repeat(400).slice(0, 1994)}맨끝표시끝!`;
  state.items = [];
  state.series = [];
  state.record.photos = [];
  state.record.days = [{ day: TODAY, memo: full.slice(1) }];
  const release = holdPagesAt(`${TODAY}T14:20:00+09:00`);
  try {
    const FIELD = "document.querySelector('[data-slot=day-memo] textarea')";
    const tab = await lab.openWhen(
      "/day",
      384,
      778,
      `${FIELD}?.value.length === 1999`,
      `if (sessionStorage.getItem('seeded') === null) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(state))}); }`,
    );
    // once Chrome has done what it does after the last event
    const now = () =>
      tab.evaluate<readonly [string, number]>(
        `new Promise((done) => setTimeout(() => done([${FIELD}.value, ${FIELD}.selectionEnd]), 100))`,
      );
    await tab.evaluate(`(${FIELD}.focus(), ${FIELD}.setSelectionRange(1000, 1000))`);
    const [before] = await now();
    const room = `${before.slice(0, 1000)}한${before.slice(1000)}`;
    await tab.compose("ㅎ", "하", "한");
    expect(await now()).toEqual([room, 1001]);
    await tab.compose("ㄱ", "그", "글");
    expect(await now()).toEqual([room, 1001]);
    await tab.type("a");
    expect(await now()).toEqual([room, 1001]);
    await tab.close();
  } finally {
    release();
  }
}, 120_000);
