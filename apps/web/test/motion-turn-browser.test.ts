/**
 * The turn of a week on the day and of a year on the calendar's head (D154), at each frame in a real Chrome over the
 * mock server (`support/day-lab.ts`). On a phone a week that was swiped was drawn where the finger had left the old one
 * and went home the other way, and the year beside the month came and went in one frame.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { addDays, formatFullDate, monthOf, todayOf, weekStartOf } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { wait } from "./support/list-order.ts";
import { FOLLOW, near, type Frame } from "./support/motion.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const STRIP = `document.querySelector('[role=group][aria-label="이번 주"]')`;
const head = (label: string): string =>
  `document.querySelector("main [data-slot=app-bar] button[aria-label='${label}']")`;

/** The opacity `element` is seen at: its own and that of all it stands in, up to `root`. */
const SEEN = `const seenAt = (element, root) => { let all = 1; for (let each = element; each !== null && each !== root; each = each.parentElement) all *= Number(getComputedStyle(each).opacity); return all; };`;

/** One week drawn in the strip: its Sunday's name, how far it is from its place (px), what it is seen at, and whether it can be pressed and read. */
interface Week {
  readonly sunday: string;
  readonly off: number;
  readonly seen: number;
  readonly live: boolean;
}

interface Shot {
  /** ms since the recorder began, and since the last finger was lifted (negative: none was yet). */
  readonly at: number;
  readonly lifted: number;
  readonly height: number;
  readonly weeks: ReadonlyArray<Week>;
}

/** From here on every frame of the strip is kept in `window.shots`. */
const keepFrames = (tab: Tab): Promise<unknown> =>
  tab.evaluate(`(() => {
    ${SEEN}
    const strip = ${STRIP};
    const began = performance.now();
    let up = Infinity;
    window.shots = [];
    window.addEventListener("pointerup", () => { up = performance.now(); }, true);
    const look = () => {
      const now = performance.now();
      const box = strip.getBoundingClientRect();
      const rows = [...new Set([...strip.querySelectorAll("button")].map((day) => day.parentElement))];
      window.shots.push({
        at: now - began,
        lifted: now - up,
        height: box.height,
        weeks: rows.map((row) => ({
          sunday: row.querySelector("button").getAttribute("aria-label").split(",")[0],
          off: row.querySelector("button").getBoundingClientRect().left - window.home,
          seen: seenAt(row, strip),
          live: row.closest("[inert]") === null && row.closest("[aria-hidden=true]") === null,
        })),
      });
      requestAnimationFrame(look);
    };
    window.home = strip.querySelector("button").getBoundingClientRect().left;
    look();
  })()`);

/** The frames kept until the strip has stood for 20 of them with one week in it, `name`, whole and in its place. */
const shotsToRest = async (tab: Tab, name: string): Promise<ReadonlyArray<Shot>> => {
  await untilTrue(
    tab,
    `window.shots.length > 20 && window.shots.slice(-20).every(({ weeks }) => weeks.length === 1 && weeks[0].live && weeks[0].sunday === ${JSON.stringify(name)} && weeks[0].seen === 1 && Math.abs(weeks[0].off) < 0.5)`,
  );
  return tab.evaluate("window.shots");
};

const TODAY = todayOf();
/** The Sunday of the week `by` weeks from this one, as the strip names it. */
const sunday = (by: number): string => formatFullDate(addDays(weekStartOf(TODAY), by * 7));

const openDay = async (width: number, reduceMotion = false): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const tab = await lab.openWhen(
    "/day",
    width,
    778,
    `${STRIP} !== null && document.querySelector("[data-slot=day-scroll]")?.getAttribute("aria-busy") === "false"`,
  );
  if (reduceMotion) await tab.media({ reduceMotion });
  await keepFrames(tab);
  return tab;
};

/** A finger drawn `by` px across the strip in `steps` moves, a frame apart, and lifted there. */
const swipe = async (tab: Tab, by: number, steps = 6): Promise<void> => {
  const { x, y } = await tab.evaluate<{ x: number; y: number }>(
    `(() => { const box = ${STRIP}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
  );
  const from = x - by / 2;
  await tab.touch("touchStart", from, y);
  for (let step = 1; step <= steps; step += 1) {
    await tab.touch("touchMove", from + (by * step) / steps, y);
    await wait(16);
  }
  await tab.touch("touchEnd", from + by, y);
};

const weekIn = (shots: ReadonlyArray<Shot>, name: string): ReadonlyArray<Week> =>
  shots.flatMap((shot) => shot.weeks.filter((week) => week.sunday === name));

/** In each frame one week can be pressed and read, and the strip is as tall as it was. */
const expectOneLive = (shots: ReadonlyArray<Shot>): void => {
  for (const shot of shots) {
    expect(shot.weeks.filter((week) => week.live)).toHaveLength(1);
    expect(near(shot.height, shots[0]?.height ?? 0, 0.1)).toBe(true);
  }
};

/** `week` comes in from the side `side` (1: the right) to its place, and is never seen past it or going the other way. */
const expectComesFrom = (week: ReadonlyArray<Week>, side: -1 | 1): void => {
  expect(week.some(({ off, seen }) => off * side > 1 && seen < 1)).toBe(true);
  for (const [i, { off }] of week.entries()) {
    expect(off * side).toBeGreaterThan(-0.5);
    if (i > 0) expect(off * side).toBeLessThanOrEqual((week[i - 1]?.off ?? 0) * side + 0.5);
  }
};

describe("a week that is turned comes in from the side it was turned to", () => {
  for (const width of [384, 411] as const)
    for (const [way, by] of [
      ["left to the next week", 1],
      ["right to the week before", -1],
    ] as const)
      test(`at ${width}px, swiped ${way}: the old week goes on from under the finger, the new one comes after it, and neither moves the other way`, async () => {
        const tab = await openDay(width);
        await swipe(tab, by * -150);
        const shots = await shotsToRest(tab, sunday(by));
        expectComesFrom(weekIn(shots, sunday(by)), by);
        const left = weekIn(
          shots.filter((shot) => shot.lifted > 0),
          sunday(0),
        );
        // it was drawn along by the finger, and from there on it only goes further
        expect((left[0]?.off ?? 0) * by).toBeLessThan(-10);
        for (const [i, { off }] of left.entries())
          if (i > 0) expect(off * by).toBeLessThanOrEqual((left[i - 1]?.off ?? 0) * by + 0.5);
        expectOneLive(shots);
        await tab.close();
      }, 120_000);

  test("let go short of the turn it goes home, and no other week is drawn", async () => {
    const tab = await openDay(384);
    await swipe(tab, -36);
    const shots = await shotsToRest(tab, sunday(0));
    expect(shots.some((shot) => (shot.weeks[0]?.off ?? 0) < -2)).toBe(true);
    for (const shot of shots) expect(shot.weeks.map((week) => week.sunday)).toEqual([sunday(0)]);
    await tab.close();
  }, 120_000);

  test("pressed, `›` brings it from the right and `‹` from the left", async () => {
    const tab = await openDay(384);
    await tab.evaluate(`${head("다음 주")}.click()`);
    const on = await shotsToRest(tab, sunday(1));
    expectComesFrom(weekIn(on, sunday(1)), 1);
    await tab.evaluate(`(() => { window.shots = []; ${head("이전 주")}.click(); })()`);
    const back = await shotsToRest(tab, sunday(0));
    expectComesFrom(weekIn(back, sunday(0)), -1);
    expectOneLive([...on, ...back]);
    await tab.close();
  }, 120_000);
});

describe("weeks turned one after another", () => {
  test("three swipes with no rest between them end on the third week, each coming from the right", async () => {
    const tab = await openDay(384);
    for (let turn = 0; turn < 3; turn += 1) await swipe(tab, -150, 3);
    const shots = await shotsToRest(tab, sunday(3));
    expectComesFrom(weekIn(shots, sunday(3)), 1);
    expectOneLive(shots);
    await tab.close();
  }, 120_000);

  test("`›` four times and `‹` once, 40ms apart, end on the third week", async () => {
    const tab = await openDay(384);
    for (const label of ["다음 주", "다음 주", "다음 주", "다음 주", "이전 주"]) {
      await tab.evaluate(`${head(label)}.click()`);
      await wait(40);
    }
    const shots = await shotsToRest(tab, sunday(3));
    expectOneLive(shots);
    await tab.close();
  }, 120_000);

  test("swiped on and back at once it is this week again, in its place", async () => {
    const tab = await openDay(384);
    await swipe(tab, -150, 3);
    await swipe(tab, 150, 3);
    const shots = await shotsToRest(tab, sunday(0));
    expectOneLive(shots);
    await tab.close();
  }, 120_000);
});

describe("with reduced motion", () => {
  test("a week that is turned crosses with the old one in its place", async () => {
    const tab = await openDay(384, true);
    await tab.evaluate(`${head("다음 주")}.click()`);
    const shots = await shotsToRest(tab, sunday(1));
    for (const shot of shots)
      for (const week of shot.weeks) expect(Math.abs(week.off)).toBeLessThan(0.5);
    expect(weekIn(shots, sunday(1)).some(({ seen }) => seen > 0 && seen < 1)).toBe(true);
    await tab.close();
  }, 120_000);
});

const YEAR = Number(monthOf(TODAY).slice(0, 4));

/**
 * The head of a month, read at a frame: what the year of last year is seen at (-1: it is not drawn), what the words
 * `다가오는 날` are seen at (0: folded), how many names a reader is given, and what must stand: the name's left, top and
 * height, the head's height, `‹` and `›`. Last, the end of the words from the start of the count.
 */
const HEAD_READ = `(() => {
  ${SEEN}
  const bar = document.querySelector("main [data-slot=app-bar]");
  const title = bar.querySelector("h1");
  const name = title.getBoundingClientRect();
  const year = [...title.querySelectorAll("span")].find((each) => each.childElementCount === 0 && each.textContent === "${YEAR - 1}년");
  const upcoming = bar.querySelector("button[aria-label^='다가오는 날']");
  const words = upcoming?.querySelector("span");
  const count = words?.nextElementSibling;
  const shown = words != null && getComputedStyle(words).display !== "none";
  const reader = document.createTreeWalker(title, NodeFilter.SHOW_TEXT, (node) => node.parentElement.closest("[aria-hidden=true]") === null ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
  let months = 0;
  while (reader.nextNode() !== null) if (/월$/.test(reader.currentNode.data)) months += 1;
  const left = (label) => bar.querySelector("button[aria-label='" + label + "']").getBoundingClientRect().left;
  return [
    year === undefined ? -1 : seenAt(year, title),
    shown ? seenAt(words, upcoming) : 0,
    months,
    name.left, name.top, name.height, bar.getBoundingClientRect().height, left("이전 달"), left("다음 달"),
    shown ? count.getBoundingClientRect().left - words.getBoundingClientRect().right : 0,
  ];
})()`;

const between = (value: number | undefined): boolean =>
  value !== undefined && value > 0.02 && value < 0.98;

const expectHeadStands = (frames: ReadonlyArray<Frame>): void => {
  for (const frame of frames) {
    expect(frame.v[2]).toBe(1);
    for (const at of [3, 4, 5, 6, 7, 8])
      expect(near(frame.v[at] ?? 0, frames[0]?.v[at] ?? -99, 0.5)).toBe(true);
  }
};

describe("the year beside the month on the calendar's head", () => {
  for (const [how, reduceMotion] of [
    ["", false],
    [", and with reduced motion", true],
  ] as const)
    for (const width of [384, 411] as const)
      test(`at ${width}px${how}, the year and the words of 다가오는 날 cross as the calendar goes to last year and back, and the name and \`‹ ›\` stand`, async () => {
        if (lab === undefined) throw new Error("the lab did not start");
        const tab = await lab.openCalendar(width, 778, `${YEAR}-01`);
        if (reduceMotion) await tab.media({ reduceMotion });
        await untilTrue(tab, "document.fonts.status === 'loaded'");
        const gone = await tab.evaluate<ReadonlyArray<Frame>>(
          FOLLOW(`${head("이전 달")}.click()`, HEAD_READ, 1200),
        );
        // as it was in the frame it is pressed in, not at once what it will be
        expect(gone[0]?.v[0]).toBeLessThan(0.02);
        expect(gone[0]?.v[1]).toBeGreaterThan(0.98);
        expect(gone.some((frame) => between(frame.v[0]))).toBe(true);
        expect(gone.some((frame) => between(frame.v[1]))).toBe(true);
        expect(gone.at(-1)?.v.slice(0, 2)).toEqual([1, 0]);
        expectHeadStands(gone);
        // the words that go stay where they stood by the count
        for (const frame of gone)
          if ((frame.v[1] ?? 0) > 0)
            expect(near(frame.v[9] ?? 0, gone[0]?.v[9] ?? -99, 0.5)).toBe(true);

        const back = await tab.evaluate<ReadonlyArray<Frame>>(
          FOLLOW(`${head("다음 달")}.click()`, HEAD_READ, 1200),
        );
        expect(back.some((frame) => between(frame.v[0]))).toBe(true);
        expect(back.some((frame) => between(frame.v[1]))).toBe(true);
        expect(back.at(-1)?.v.slice(0, 2)).toEqual([-1, 1]);
        expectHeadStands(back);
        await tab.close();
      }, 120_000);

  for (const page of ["growth", "album"] as const)
    test(`on /${page}, where the whole screen fades with the month, the name has no fade of its own`, async () => {
      if (lab === undefined) throw new Error("the lab did not start");
      const tab = await lab.openWhen(
        `/${page}?m=${YEAR}-01`,
        384,
        778,
        `document.querySelector("main:not([aria-busy]) [data-slot=app-bar] h1") !== null`,
      );
      const frames = await tab.evaluate<ReadonlyArray<Frame>>(
        FOLLOW(`${head("이전 달")}.click()`, HEAD_READ, 1200),
      );
      expect(frames.at(-1)?.v[0]).toBe(1);
      for (const frame of frames) expect([-1, 1]).toContain(frame.v[0]);
      await tab.close();
    }, 120_000);
});
