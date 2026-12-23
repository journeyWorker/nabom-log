/**
 * `목록` and `시간표` pressed in the head that scrolls with the day, in a real Chrome over the mock server: the head stays
 * under the finger, the band of what has no time is folded to a line under it, and the hours are under that.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  dayShown,
  dayWorld,
  hourLine,
  openList,
  pressAt,
  SCROLL,
  scrollTo,
  seen,
  settled,
  TODAY,
  VIEW,
  type Seen,
} from "./support/day-scroll.ts";
import { boxOf, keep } from "./support/list-order.ts";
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

const LINE = `document.querySelector("[data-slot=band-line] button")`;

/** Presses the choice `name` and reads where the head stands in every frame of the 500ms after it. */
const follow = (tab: Tab, name: "목록" | "시간표") =>
  tab.evaluate<ReadonlyArray<ReadonlyArray<number>>>(
    `new Promise((done) => { const frames = []; const start = performance.now(); ${VIEW(name)}.click(); const look = () => { frames.push(["main [data-slot=app-bar]", "main [role=group][aria-label='이번 주']", "main h2", "[role=radiogroup]"].map((find) => document.querySelector(find).getBoundingClientRect().top)); if (performance.now() - start < 500) requestAnimationFrame(look); else done(frames); }; look(); })`,
  );

const headOf = async (tab: Tab): Promise<ReadonlyArray<number>> => {
  const at = await seen(tab);
  return [at.bar, at.week, at.date, at.choice];
};

const foldedAt = (at: Seen) => {
  if (at.line === null || at.axis === null) throw new Error("the folded line and the hours");
  return { ...at, line: at.line, axis: at.axis };
};

describe("schedule.day-scroll.08: `시간표` pressed leaves the head where it was pressed, with the folded line and the hours under it", () => {
  for (const [by, width, height] of [
    [0, 384, 778],
    [70, 384, 778],
    [0, 859, 898],
  ] as const) {
    test(`schedule.day-scroll.08: at ${width}x${height}, the day scrolled ${by}px, the head does not move a pixel at any frame, there and back, and the hour before now is under the line`, async () => {
      const tab = await openList(lab!, width, height, dayWorld());
      await scrollTo(tab, by);
      const before = await headOf(tab);
      for (const round of [1, 2]) {
        const there = await follow(tab, "시간표");
        const start = there[0] ?? [];
        for (const frame of there) expect(frame, `there ${round}`).toEqual(start);
        await settled(tab);
        expect(await headOf(tab)).toEqual(before);
        const at = foldedAt(await seen(tab));
        if (round === 1) await keep(tab, `day-${width}-pressed-${by}`);
        expect(at.band).toBeNull();
        expect(at.line.top).toBeGreaterThan(at.choice);
        expect(at.line.bottom).toBeLessThan(at.view.bottom);
        expect((await hourLine(tab, 13)) - at.line.bottom).toBeCloseTo(18, 0);
        const back = await follow(tab, "목록");
        for (const frame of back) expect(frame, `back ${round}`).toEqual(start);
        await settled(tab);
        expect(await headOf(tab)).toEqual(before);
      }
      await tab.close();
    }, 120_000);
  }

  test("schedule.day-scroll.08: a day shorter than the screen is no exception: back in its list the head is where it was", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld(0), "/day/2026-12-01");
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    /* the week goes by, the choice is still there to be pressed */
    const { top } = await seen(tab);
    await scrollTo(tab, top + 90);
    const before = await headOf(tab);
    const frames = await follow(tab, "목록");
    for (const frame of frames) expect(frame).toEqual(frames[0]);
    await settled(tab);
    expect(await headOf(tab)).toEqual(before);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.08: up, the head stays and the hours before come out under it; down, it goes by and the line stands under the app's head", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const at = foldedAt(await seen(tab));
    await scrollTo(tab, at.top - 112);
    const up = foldedAt(await seen(tab));
    expect(up.week).toBe(at.week);
    expect(up.line).toEqual(at.line);
    expect(up.axis - at.axis).toBeCloseTo(112, 0);
    expect((await hourLine(tab, 11)) - up.line.bottom).toBeCloseTo(18, 0);
    await scrollTo(tab, at.top + 100);
    const down = foldedAt(await seen(tab));
    expect(at.week - down.week).toBeCloseTo(100, 0);
    expect(down.passed).toBeNull();
    await scrollTo(tab, at.top + 400);
    const past = await seen(tab);
    expect(past.passed?.top ?? 0).toBeCloseTo(past.view.top, 0);
    expect(past.dateEnd).toBeLessThan(past.view.top);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.08: `보기` opens the band where its line is, and pressed over the hours goes to the band", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const at = foldedAt(await seen(tab));
    const heights = await tab.evaluate<ReadonlyArray<number>>(
      `new Promise((done) => { const frames = []; const start = performance.now(); ${LINE}.click(); const look = () => { const band = document.querySelector("[data-slot=untimed-band]"); if (band !== null) frames.push(band.getBoundingClientRect().height); if (performance.now() - start < 500) requestAnimationFrame(look); else done(frames); }; requestAnimationFrame(look); })`,
    );
    await settled(tab);
    const open = await seen(tab);
    expect(open.week).toBe(at.week);
    expect(open.choice).toBe(at.choice);
    expect(open.line).toBeNull();
    expect(open.band ?? 0).toBeCloseTo(at.line.top, 0);
    /* it gives what is under it its room over the frames, not at once */
    const whole = heights.at(-1) ?? 0;
    expect(whole).toBeGreaterThan(200);
    expect(heights.filter((height) => height > 60 && height < whole - 10).length).toBeGreaterThan(
      2,
    );
    expect(
      await tab.evaluate(`document.querySelector("[data-slot=untimed-band] input") !== null`),
    ).toBe(true);

    /* over the hours: folded again by the two presses, and gone by */
    await pressAt(tab, VIEW("목록"));
    await settled(tab);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    await scrollTo(tab, at.top + 400);
    await pressAt(tab, `document.querySelector("[data-slot=passed-line] button")`);
    await untilTrue(
      tab,
      `Math.abs((document.querySelector("[data-slot=untimed-band]")?.getBoundingClientRect().top ?? -999) - ${SCROLL}.getBoundingClientRect().top) < 1`,
    );
    await settled(tab);
    const band = await seen(tab);
    expect(band.passed).toBeNull();
    expect(band.band ?? 0).toBeCloseTo(band.view.top, 0);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.08: an hour under the head that takes the focus is brought out from under it, and a block carried to the edge under the head scrolls the hours", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const at = foldedAt(await seen(tab));
    await tab.evaluate(
      `document.querySelectorAll("[data-slot=time-axis] > button")[4].focus({ focusVisible: true })`,
    );
    await settled(tab);
    expect(await hourLine(tab, 10)).toBeGreaterThanOrEqual(at.line.bottom - 1);

    await scrollTo(tab, at.top);
    const block = `[...document.querySelectorAll("[data-slot=time-block]")].find((each) => each.textContent.includes("정기 모임"))`;
    const from = await boxOf(tab, block);
    if (from === null) throw new Error("the block");
    const x = (from.left + from.right) / 2;
    await tab.mouse("mousePressed", x, from.top + 20);
    for (let step = 1; step <= 10; step += 1)
      await tab.mouse("mouseMoved", x, from.top + 20 - ((from.top - at.line.bottom) * step) / 10);
    await untilTrue(tab, `${SCROLL}.scrollTop < ${at.top - 40}`, 5000);
    expect((await seen(tab)).line).toEqual(at.line);
    await tab.mouse("mouseReleased", x, at.line.bottom + 20);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.30: what is pressed by a key and goes leaves the focus where it took the person", () => {
  test("schedule.day-scroll.30: the head's name to the date, and `보기` to the first thing to press in the band, under the head and over the hours", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    const focused = (find: string): Promise<boolean> =>
      tab.evaluate<boolean>(
        `document.activeElement !== document.body && document.activeElement === ${find}`,
      );
    const press = async (find: string): Promise<void> => {
      await tab.evaluate(`${find}.focus({ preventScroll: true })`);
      await tab.key("Enter");
      await settled(tab);
    };
    await scrollTo(tab, 500);
    const name = `document.querySelector("main h1 button")`;
    expect(await tab.evaluate(`${name}.getAttribute("aria-label")`)).toBe(
      "다섯째 주 · 30일 월요일, 맨 위로",
    );
    await press(name);
    await untilTrue(tab, `${SCROLL}.scrollTop === 0`);
    await settled(tab);
    expect(await focused(`document.querySelector("main h2")`)).toBe(true);
    const first = `document.querySelector("[data-slot=untimed-band]")?.querySelector("a[href], button")`;
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    /* the words of the line are on one baseline: the circles beside them lift none */
    const tops = await tab.evaluate<ReadonlyArray<number>>(
      `(() => { const words = ${LINE}.firstElementChild; const walk = document.createTreeWalker(words, NodeFilter.SHOW_TEXT); const tops = []; while (walk.nextNode()) { if (walk.currentNode.data.trim() === "") continue; const range = document.createRange(); range.selectNodeContents(walk.currentNode); tops.push(range.getBoundingClientRect().top); } return tops; })()`,
    );
    expect(tops.length).toBeGreaterThan(3);
    for (const top of tops) expect(top).toBeCloseTo(tops[0] ?? 0, 0);
    await press(LINE);
    expect(await focused(first)).toBe(true);
    await scrollTo(tab, 1200);
    await press(`document.querySelector("[data-slot=passed-line] button")`);
    await untilTrue(tab, `document.querySelector("[data-slot=passed-line]") === null`);
    expect(await focused(first)).toBe(true);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.09: a day with no plan at a time is not folded (D87)", () => {
  test("schedule.day-scroll.09: `시간표` pressed on it leaves the head where it was with the band open under it and the hours under that", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld(), "/day/2026-12-02");
    const before = await headOf(tab);
    const frames = await follow(tab, "시간표");
    for (const frame of frames) expect(frame).toEqual(frames[0]);
    await settled(tab);
    expect(await headOf(tab)).toEqual(before);
    const at = await seen(tab);
    expect(at.line).toBeNull();
    expect(at.passed).toBeNull();
    expect(at.top).toBe(0);
    expect(at.band ?? 0).toBeGreaterThan(at.choice);
    expect(at.axis ?? 0).toBeGreaterThan(at.band ?? 0);
    await tab.close();
  }, 120_000);
});

/** The reads of the server answer `window.__late` ms late. */
const LATE = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(input instanceof Request ? input.url : String(input), location.href); if (url.pathname.includes("/v1/") && window.__late > 0) await new Promise((done) => setTimeout(done, window.__late)); return real(input, init); }; })();`;

describe("schedule.day-scroll.10: a late read takes the day to no hour by itself", () => {
  test("schedule.day-scroll.10: `시간표` pressed on a day that is still read keeps the head on the screen, and the reads that come leave it there", async () => {
    const tab = await openList(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await tab.evaluate("window.__late = 1500");
    await tab.evaluate(
      `document.querySelector('[role=group][aria-label="이번 주"] [aria-label^="12월 1일"]').click()`,
    );
    await untilTrue(tab, `document.querySelector("main h2").textContent.startsWith("12월 1일")`);
    expect(await tab.evaluate(`${SCROLL}.getAttribute("aria-busy")`)).toBe("true");
    const before = await headOf(tab);
    const frames = await tab.evaluate<ReadonlyArray<{ head: number; seen: boolean }>>(
      `new Promise((done) => { const frames = []; ${VIEW("시간표")}.click(); const start = performance.now(); const look = () => { const choice = document.querySelector("[role=radiogroup]"); frames.push({ head: choice.getBoundingClientRect().top, seen: getComputedStyle(choice).visibility === "visible" }); if (performance.now() - start < 4000) requestAnimationFrame(look); else done(frames); }; look(); })`,
    );
    await dayShown(tab, "2026-12-01");
    for (const frame of frames) expect(frame).toEqual({ head: before[3], seen: true });
    expect((await seen(tab)).line).not.toBeNull();
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.10: the hours the person has scrolled to stay when what stands over them is read late", async () => {
    const tab = await openList(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    await pressAt(tab, LINE);
    await settled(tab);
    await scrollTo(tab, 1200);
    const before = await seen(tab);
    /* what a read that comes late does to the band: it is taller */
    await tab.evaluate(
      `document.querySelector("[data-slot=untimed-band]").style.paddingBottom = "80px"`,
    );
    await settled(tab);
    expect((await seen(tab)).axis).toBeCloseTo(before.axis ?? 0, 0);
    await tab.close();
  }, 120_000);
});
