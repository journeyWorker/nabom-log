/**
 * The line that adds (`일정 추가`) under the day's list, in the app itself (`support/day-lab.ts`: the dev server with its
 * mock account, a real Chrome), frame by frame: it slides (`Follow`) only when the person changed the day's lines, and
 * a read (the day's first, another day's) moves nothing (D40). The reads are opened on Tuesday 1 December 2026, 10:00 in
 * Seoul, in the mock's month: each day opened has another number of lines than the one before it, so the line that adds
 * has somewhere else to be. What the person writes is written by the machine's own clock: a row put on a day under a
 * clock set back hours went away again by itself, which is not what these ask.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { ROWS_BOX } from "./support/day-scroll.ts";
import { keep, LIST_READY, wait } from "./support/list-order.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const NOW = Date.parse("2026-12-01T10:00:00+09:00");

/**
 * From the frame it is first seen, each frame of the line that adds: the milliseconds since `window.__from`, how far a
 * slide carries it from its place (`translateY`, px), and where it is seen (its top on the screen, px).
 * Installed before the app, so the first frames are in it.
 */
const RECORDER = `(() => { window.__follow = []; window.__from = performance.now(); const tick = () => { const scroll = document.querySelector("[data-slot=day-scroll]"); const follow = scroll?.querySelector("[data-slot=follow]"); if (follow != null && getComputedStyle(${ROWS_BOX}).visibility === "visible") { const transform = getComputedStyle(follow).transform; window.__follow.push([Math.round(performance.now() - window.__from), transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42, follow.getBoundingClientRect().top]); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })();`;

type Frame = readonly [number, number, number];

/** The frames seen since the last call, and a new start. */
const framesOf = async (tab: Tab): Promise<ReadonlyArray<Frame>> =>
  tab.evaluate<ReadonlyArray<Frame>>(
    `(() => { const frames = window.__follow; window.__follow = []; window.__from = performance.now(); return frames; })()`,
  );

/** How far a slide carried the line that adds from its place, at most. */
const farthest = (frames: ReadonlyArray<Frame>): number =>
  Math.max(0, ...frames.map(([, y]) => Math.abs(y)));

/** The frames the line that adds was seen on its way, between where it was and where it came to rest. */
const onTheWay = (frames: ReadonlyArray<Frame>): ReadonlyArray<Frame> => {
  const from = frames[0]?.[2] ?? 0;
  const to = frames.at(-1)?.[2] ?? 0;
  return frames.filter(
    ([, , top]) => top > Math.min(from, to) + 0.5 && top < Math.max(from, to) - 0.5,
  );
};

const LINES = `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length`;

/** The week strip: its seven days. */
const STRIP = `document.querySelector('[role=group][aria-label="이번 주"]')`;

/** The week strip's day `by` days from the one chosen, pressed. */
const pressDay = (tab: Tab, by: number): Promise<unknown> =>
  tab.evaluate(
    `(() => { const days = [...${STRIP}.querySelectorAll("[data-fade-active] button")]; days[days.findIndex((day) => day.getAttribute("aria-current") === "date") + ${String(by)}].click(); })()`,
  );

/** The date the week strip has chosen, as it reads it. */
const CHOSEN = `${STRIP}?.querySelector("[aria-current=date]")?.getAttribute("aria-label")`;

/**
 * Another day opened by `go`: the frames of the line that adds from then until the day is drawn and a while after, and
 * the day's lines before and after.
 */
const anotherDay = async (
  tab: Tab,
  go: () => Promise<unknown>,
): Promise<{
  readonly before: number;
  readonly after: number;
  readonly frames: ReadonlyArray<Frame>;
}> => {
  const day = await tab.evaluate<string>(CHOSEN);
  const before = await tab.evaluate<number>(LINES);
  await framesOf(tab);
  await go();
  await untilTrue(
    tab,
    `${CHOSEN} !== ${JSON.stringify(day)} && document.querySelector("[data-slot=day-scroll]")?.getAttribute("aria-busy") === "false"`,
  );
  await wait(1500);
  return { before, after: await tab.evaluate<number>(LINES), frames: await framesOf(tab) };
};

/** Opens the day at 384px, the recorder running from before its first frame (`before`: a clock, run first). */
const openDay = (before = ""): Promise<Tab> =>
  lab!.openWhen("/day", 384, 805, LIST_READY, before + RECORDER);

describe("schedule.list-order.31: what a read brings slides nothing", () => {
  test("schedule.list-order.31: at 384px the line that adds stands still from the first frame the day is seen, and when another day is opened by the week strip (another page, then the same page) or by a swipe of it", async () => {
    const tab = await openDay(clockShim(NOW - Date.now()));
    await wait(1200);
    const first = await framesOf(tab);
    expect(first.length).toBeGreaterThan(30);
    expect(farthest(first)).toBeLessThan(0.5);

    // tomorrow, pressed in the week strip: the day's page of a date
    const tomorrow = await anotherDay(tab, () => pressDay(tab, 1));
    expect(tomorrow.after).not.toBe(tomorrow.before);
    expect(farthest(tomorrow.frames)).toBeLessThan(0.5);

    // the day after, pressed: the same page, another day's read
    const after = await anotherDay(tab, () => pressDay(tab, 1));
    expect(after.after).not.toBe(after.before);
    expect(farthest(after.frames)).toBeLessThan(0.5);

    // the week strip swiped to the next week: the same day of the week a week on
    const strip = await tab.evaluate<{ x: number; y: number }>(
      `(() => { const box = ${STRIP}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
    );
    const swiped = await anotherDay(tab, async () => {
      await tab.touch("touchStart", strip.x + 120, strip.y);
      for (let step = 1; step <= 12; step += 1) {
        await tab.touch("touchMove", strip.x + 120 - step * 20, strip.y);
        await wait(16);
      }
      await tab.touch("touchEnd", strip.x - 120, strip.y);
    });
    await keep(tab, "day-follow-384-swiped");
    expect(swiped.after).not.toBe(swiped.before);
    expect(farthest(swiped.frames)).toBeLessThan(0.5);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.32: what the person does still slides", () => {
  test("schedule.list-order.32: at 384px a line written makes the line that adds slide down in about 200ms and a row moved down slides to its place; at 1440×1400 (the day does not scroll) a row of 언젠가 put at the end and taken back (되돌리기) gives the room back, the line that adds sliding up", async () => {
    const tab = await openDay();
    await wait(800);
    await framesOf(tab);

    // a line is written and Enter pressed
    const lines = await tab.evaluate<number>(LINES);
    await tab.evaluate(
      `(() => { const field = document.querySelector('[data-slot=day-scroll] input[placeholder="일정 추가"]'); field.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "새로 적은 줄"); field.dispatchEvent(new Event("input", { bubbles: true })); })()`,
    );
    await tab.key("Enter");
    await untilTrue(tab, `${LINES} === ${String(lines + 1)}`);
    await wait(800);
    /* the slide is the line's own `translateY`: the scroll that keeps it in sight is smooth too and runs against it, so where it is seen on the screen is the two together */
    const frames = await framesOf(tab);
    const moving = ([, slide]: Frame): boolean => Math.abs(slide) > 0.5;
    const first = frames.findIndex(moving);
    const last = frames.findLastIndex(moving);
    // it is seen on its way for about 200ms
    expect(frames.filter(moving).length).toBeGreaterThan(1);
    /* a busy machine drops frames, so the frames on the way span less than the slide lasts, and the still ones around them more: no less than 150ms is asked of the still ones, no more than 300ms of those on the way (#168) */
    expect((frames[last + 1]?.[0] ?? 0) - (frames[first - 1]?.[0] ?? 0)).toBeGreaterThan(150);
    expect((frames[last]?.[0] ?? 0) - (frames[first]?.[0] ?? 0)).toBeLessThan(300);

    // the first row moved down by its button: it slides to its place
    const moved = await tab.evaluate<ReadonlyArray<number>>(
      `(async () => { const row = document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row]"); const seen = []; row.querySelector("[data-move=down]").click(); const started = performance.now(); await new Promise((done) => { const tick = () => { const transform = getComputedStyle(row).transform; seen.push(transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42); if (performance.now() - started < 600) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); }); return seen; })()`,
    );
    expect(Math.max(...moved.map(Math.abs))).toBeGreaterThan(10);
    expect(Math.abs(moved.at(-1) ?? 1)).toBeLessThan(0.5);
    await tab.close();

    // a row of 언젠가 put at the end of the day by a press, then taken back by the toast's 되돌리기
    const wide = await lab!.openWhen(
      "/day",
      1440,
      1400,
      `${LIST_READY} && document.querySelectorAll("[data-slot=side-rows] [data-slot=side-row]").length > 0`,
      RECORDER,
    );
    const count = await wide.evaluate<number>(LINES);
    await wide.evaluate(
      `[...document.querySelectorAll("[data-slot=side-rows] [data-slot=side-row]")].find((each) => each.getAttribute("aria-label").startsWith("사진 앨범 만들기")).click()`,
    );
    await untilTrue(wide, `document.querySelector("[data-slot=drop-end]")?.tagName === "BUTTON"`);
    await wait(400);
    await wide.evaluate(`document.querySelector("[data-slot=drop-end]").click()`);
    await untilTrue(wide, `${LINES} === ${String(count + 1)}`);
    await wait(1000);
    await framesOf(wide);
    await wide.evaluate(
      `[...document.querySelectorAll("button")].find((each) => each.textContent.trim() === "되돌리기").click()`,
    );
    await untilTrue(wide, `${LINES} === ${String(count)}`);
    await wait(800);
    await keep(wide, "day-follow-1440-taken-back");
    expect(onTheWay(await framesOf(wide)).length).toBeGreaterThan(2);
    await wide.close();
  }, 120_000);
});
