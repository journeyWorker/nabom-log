/**
 * The day of a phone as one scroll under its head, in a real Chrome over the mock server: what goes by, what stands, and
 * what the head says of it. jsdom has no layout, so where things are is asked here.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  DAY,
  dayShown,
  dayWorld,
  hourLine,
  INSTALLABLE,
  openList,
  openTimetable,
  PHONE_FACE,
  pressAt,
  SCROLL,
  scrollTo,
  seen,
  settled,
  TODAY,
  TOMORROW,
  VIEW,
} from "./support/day-scroll.ts";
import { raiseKeyboard } from "./support/evening.ts";
import { boxOf, centre, hold, keep, rest, titles, wait } from "./support/list-order.ts";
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

const GUIDE = `[...document.querySelectorAll("main [data-slot=alert]")].find((each) => each.textContent.includes("홈 화면에 추가"))`;
const WRITE = `document.querySelector("[data-slot=day-list] input")`;

describe("schedule.day-scroll.01: everything under the head of a phone is one scroll", () => {
  for (const view of ["list", "timetable"] as const) {
    test(`schedule.day-scroll.01: at 384x778 the ${view} goes by from the week's days to the install guide, and the head and the tabs stand`, async () => {
      const open = view === "list" ? openList : openTimetable;
      const tab = await open(lab!, 384, 778, dayWorld() + INSTALLABLE);
      await scrollTo(tab, 0);
      const start = await seen(tab);
      const bar = await boxOf(tab, `document.querySelector("nav")`);
      expect(start.view.top).toBeCloseTo(start.bar, 0);
      expect(start.week).toBeCloseTo(start.bar, 0);
      expect(start.date).toBeGreaterThan(start.week);
      /* the week, the date and the rows go by together, as far as they are scrolled */
      await scrollTo(tab, 60);
      const on = await seen(tab);
      expect(on.bar).toBe(start.bar);
      expect(start.week - on.week).toBeCloseTo(60, 0);
      expect(start.date - on.date).toBeCloseTo(60, 0);
      await scrollTo(tab, 100_000);
      const end = await seen(tab);
      const guide = await boxOf(tab, GUIDE);
      expect(end.dateEnd).toBeLessThan(end.view.top);
      if (guide === null) throw new Error("the install guide");
      /* the last of the day is the guide, whole over the tabs */
      expect(guide.top).toBeGreaterThan(end.view.top);
      expect(guide.bottom).toBeLessThanOrEqual((bar?.top ?? 0) + 0.5);
      expect(await boxOf(tab, `document.querySelector("nav")`)).toEqual(bar);
      expect(
        await tab.evaluate(`document.querySelector("[data-slot=app-bar]").dataset.scrolled`),
      ).toBe("");
      await tab.close();
    }, 120_000);
  }

  test("schedule.day-scroll.01: the last hour of the day can be scrolled to under the line over the hours", async () => {
    const tab = await openTimetable(lab!, 384, 778, dayWorld());
    await scrollTo(tab, 100_000);
    const { passed, axis } = await seen(tab);
    if (passed === null || axis === null) throw new Error("the hours");
    const last = await tab.evaluate<number>(
      `[...document.querySelectorAll("[data-slot=time-axis] > button")].at(-1).getBoundingClientRect().top`,
    );
    expect(last).toBeGreaterThanOrEqual(passed.bottom);
    expect(last).toBeLessThan(passed.bottom + 60);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.02: the soft keyboard folds nothing of the one scroll and the line that is written stays in sight", () => {
  test("schedule.day-scroll.02: at 384x778 the keyboard comes up (373px are left) and goes; the head, the week and the photos keep their heights and the writing line is whole over the keyboard", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await scrollTo(tab, 100_000);
    const heights = `[...document.querySelectorAll("main [data-slot=app-bar], main [role=group][aria-label='이번 주'], [data-slot=day-over]")].map((each) => each.offsetHeight)`;
    const before = await tab.evaluate(heights);
    const at = await centre(tab, WRITE, false);
    await tab.click(at.x, at.y);
    await untilTrue(tab, `document.activeElement === ${WRITE}`);
    await raiseKeyboard(tab, 384, 778, 405);
    await wait(700);
    await rest(tab);
    await keep(tab, "day-384x373-keyboard");
    expect(await tab.evaluate(heights)).toEqual(before);
    const { view } = await seen(tab);
    const line = await boxOf(tab, WRITE);
    if (line === null) throw new Error("the writing line");
    expect(line.top).toBeGreaterThanOrEqual(view.top);
    /* clear of the fade at the foot too */
    expect(line.bottom).toBeLessThanOrEqual(view.bottom - 23.5);
    expect(view.bottom).toBeLessThanOrEqual(373);
    await tab.viewport(384, 778);
    await wait(700);
    const back = await boxOf(tab, WRITE);
    expect(back?.bottom ?? 1000).toBeLessThanOrEqual((await seen(tab)).view.bottom + 0.5);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.02: a row carried from the end of the list to the top edge brings the head back in and is put where it is let go", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await scrollTo(tab, 100_000);
    const rows = await titles(tab, "list-rows");
    const last = `[...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].at(-2)`;
    const from = await centre(tab, `${last}.querySelector("[data-slot=row-grip]")`, false);
    const { view, top } = await seen(tab);
    await hold(tab, from, { x: from.x, y: view.top + 20 });
    await untilTrue(tab, `${SCROLL}.scrollTop < ${top - 200}`, 10_000);
    await tab.touch("touchEnd", from.x, view.top + 20);
    await wait(800);
    const now = await titles(tab, "list-rows");
    const moved = rows.at(-2) ?? "";
    expect(now.indexOf(moved)).toBeLessThan(rows.length - 5);
    expect([...now].toSorted()).toEqual([...rows].toSorted());
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.03: the date that has gone by is the head's name, and a press on it goes back to the top", () => {
  test("schedule.day-scroll.03: the name changes once nothing of the date line is seen, back once it is, and pressed it brings the week's days back", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    const start = await seen(tab);
    const week = "11월 다섯째 주";
    const passed = "다섯째 주 · 30일 월";
    expect(start.title).toBe(week);
    const line = await boxOf(tab, `document.querySelector("[data-slot=day-over] > div")`);
    const gone = (line?.bottom ?? 0) - start.view.top;
    /* a pixel of the date line is seen */
    await scrollTo(tab, gone - 1);
    expect((await seen(tab)).title).toBe(week);
    await scrollTo(tab, gone + 1);
    expect((await seen(tab)).title).toBe(passed);
    await scrollTo(tab, gone - 1);
    expect((await seen(tab)).title).toBe(week);
    /* back by less than a pixel at a time: the edge of the line is met before any of it is seen */
    await scrollTo(tab, gone + 1);
    for (const by of [0.5, 0, -0.25, -0.5]) {
      await tab.evaluate(`${SCROLL}.scrollTop = ${gone + by}`);
      await wait(60);
    }
    await scrollTo(tab, gone - 3);
    expect((await seen(tab)).title).toBe(week);
    await scrollTo(tab, gone - 30);
    expect((await seen(tab)).title).toBe(week);
    await scrollTo(tab, 500);
    const name = `document.querySelector("main h1 button")`;
    expect(await tab.evaluate(`${name}.hasAttribute("aria-haspopup")`)).toBe(false);
    await pressAt(tab, name);
    await untilTrue(tab, `${SCROLL}.scrollTop === 0`);
    await settled(tab);
    const back = await seen(tab);
    expect(back.week).toBeCloseTo(start.week, 0);
    expect(back.title).toBe(week);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.03: with a reduced motion it is there at once", async () => {
    const tab = await openList(lab!, 384, 778, dayWorld());
    await tab.media({ reduceMotion: true });
    await scrollTo(tab, 500);
    expect(
      await tab.evaluate(
        `(() => { document.querySelector("main h1 button").click(); return ${SCROLL}.scrollTop; })()`,
      ),
    ).toBe(0);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.04: the head's name is one line beside `오늘` on a narrow phone", () => {
  for (const width of [360, 384]) {
    test(`schedule.day-scroll.04: at ${width}px, another day's name in the head is one line, whole, clear of the steps, and the head keeps its height`, async () => {
      const tab = await openList(lab!, width, 700, dayWorld() + PHONE_FACE, "/day/2026-12-28");
      const { bar } = await seen(tab);
      await tab.evaluate(
        `document.querySelector("[data-slot=day-tail]").style.minHeight = "900px"`,
      );
      await scrollTo(tab, 500);
      await keep(tab, `day-${width}-passed-title`);
      const name = await tab.evaluate<{
        text: string;
        whole: boolean;
        height: number;
        right: number;
        steps: number;
      }>(
        `(() => { const words = document.querySelector("main h1 button span span"); const press = document.querySelector("main h1 button").getBoundingClientRect(); const today = [...document.querySelectorAll("main [data-slot=app-bar] button")].find((each) => each.textContent.trim() === "오늘"); return { text: words.textContent, whole: words.scrollWidth <= words.clientWidth, height: words.getBoundingClientRect().height, right: press.right, steps: today.closest("[data-slot=month-steps]").getBoundingClientRect().left }; })()`,
      );
      expect(name.text).toBe("다섯째 주 · 28일 월");
      expect(name.whole, JSON.stringify(name)).toBe(true);
      expect(name.right, JSON.stringify(name)).toBeLessThanOrEqual(name.steps);
      expect(name.height, JSON.stringify(name)).toBeLessThan(32);
      expect((await seen(tab)).bar).toBe(bar);
      await tab.close();
    }, 120_000);
  }
});

/** The reads of the server answer `ms` late from now on (`window.__late`), and none answers while `window.__down`. */
const LATE = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(input instanceof Request ? input.url : String(input), location.href); if (url.pathname.includes("/v1/")) { if (window.__down === true) throw new TypeError("no connection"); if (window.__late > 0) await new Promise((done) => setTimeout(done, window.__late)); } return real(input, init); }; })();`;

/** Every frame from now on: whether the day is seen, and where what is seen stands. */
const WATCH = `(() => {
  window.__frames = [];
  const at = (find) => { const each = document.querySelector(find); if (each === null || getComputedStyle(each).visibility === "hidden") return null; const box = each.getBoundingClientRect(); return box.height === 0 ? null : Math.round(box.top * 10) / 10; };
  const look = () => {
    window.__frames.push({
      name: document.querySelector("main h2")?.textContent ?? null,
      title: document.querySelector("main h1")?.textContent ?? null,
      chosen: document.querySelector("main [role=group] [aria-current=date]")?.getAttribute("aria-label") ?? null,
      line: at("[data-slot=band-line]"),
      passed: at("[data-slot=passed-line] button"),
      week: at("main [role=group][aria-label='이번 주']"),
      date: at("main h2"),
      choice: at("[role=radiogroup]"),
      row: at("[data-fade-active] [data-slot=list-rows] > :first-child"),
      write: at("[data-fade-active] [data-slot=follow]"),
      axis: at("[data-fade-active] [data-slot=time-axis]"),
      guide: ${GUIDE} === undefined ? null : Math.round(${GUIDE}.getBoundingClientRect().top),
    });
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

type Frame = Readonly<Record<string, number | string | null>>;

/** Every place each thing was seen at, in the order it was. */
const placesOf = (frames: ReadonlyArray<Frame>, what: string): ReadonlyArray<unknown> => [
  ...new Set(frames.map((frame) => frame[what]).filter((at) => at !== null)),
];

describe("schedule.day-scroll.20: reads that are late move nothing that is seen", () => {
  test("schedule.day-scroll.20: the app opened as its list, every read 1.5s late: each thing is first seen where it stays", async () => {
    const tab = await openList(
      lab!,
      384,
      778,
      `window.__late = 1500; ${dayWorld()}${LATE}${WATCH}`,
    );
    await wait(2500);
    const frames = await tab.evaluate<ReadonlyArray<Frame>>("window.__frames");
    for (const what of ["week", "date", "choice", "row", "write"])
      expect(placesOf(frames, what), what).toHaveLength(1);
    await tab.close();
  }, 120_000);

  for (const view of ["list", "timetable"] as const) {
    test(`schedule.day-scroll.20: another day pressed in the ${view}, its reads 1.5s late, is drawn once in its place`, async () => {
      const open = view === "list" ? openList : openTimetable;
      const tab = await open(lab!, 384, 778, `${dayWorld()}${LATE}`);
      await scrollTo(tab, 0);
      /* the reads the device keeps are let go of, so the day pressed is read anew */
      await tab.evaluate(`window.__late = 1500; ${WATCH}`);
      await pressAt(tab, DAY(TOMORROW));
      await dayShown(tab, TOMORROW);
      await wait(2500);
      const frames = (await tab.evaluate<ReadonlyArray<Frame>>("window.__frames")).filter(
        ({ name }) => typeof name === "string" && name.startsWith("12월 1일"),
      );
      expect(frames.length).toBeGreaterThan(30);
      const drawn = view === "list" ? ["row", "write"] : ["line", "axis"];
      for (const what of ["week", "date", "choice", ...drawn])
        expect(placesOf(frames, what), what).toHaveLength(1);
      await tab.close();
    }, 120_000);
  }
});

describe("schedule.day-scroll.32: another day opened from the timetable, its reads 1.5s late, leaves what is seen of the head where it is", () => {
  /** Every frame from the press on in which `day` is named. */
  const framesOf = async (tab: Tab, day: string): Promise<ReadonlyArray<Frame>> => {
    const frames = (await tab.evaluate<ReadonlyArray<Frame>>("window.__frames")).filter(
      ({ name }) => typeof name === "string" && name.startsWith(day),
    );
    expect(frames.length).toBeGreaterThan(30);
    return frames;
  };
  const watch = (tab: Tab): Promise<unknown> => tab.evaluate(`window.__late = 1500; ${WATCH}`);
  const stand = (frames: ReadonlyArray<Frame>, what: string, at: number): void => {
    for (const frame of frames) expect(frame[what], what).toBeCloseTo(at, 0);
  };

  for (const by of [0, 30]) {
    test(`schedule.day-scroll.32: with ${by}px of the head gone by, the week and the date stand at every frame and say the new day, and the hours come once under them`, async () => {
      const tab = await openTimetable(lab!, 384, 778, `${dayWorld()}${LATE}`);
      await scrollTo(tab, by);
      const before = await seen(tab);
      await watch(tab);
      await pressAt(tab, DAY(TOMORROW));
      await wait(700);
      await keep(tab, `day-384-unread-head-${by}`);
      await dayShown(tab, TOMORROW);
      await keep(tab, `day-384-read-head-${by}`);
      /* from before the press on: it does not go for a frame as the day changes either, the first time it does */
      stand(await tab.evaluate<ReadonlyArray<Frame>>("window.__frames"), "week", before.week);
      const frames = await framesOf(tab, "12월 1일");
      stand(frames, "date", before.date);
      stand(frames, "choice", before.choice);
      for (const { chosen } of frames) expect(chosen).toMatch(/^12월 1일/);
      expect(frames.filter(({ axis }) => axis === null).length).toBeGreaterThan(30);
      expect(placesOf(frames, "axis")).toHaveLength(1);
      expect(placesOf(frames, "line")).toHaveLength(1);
      expect((await hourLine(tab, 8)) - ((await seen(tab)).line?.bottom ?? 0)).toBeCloseTo(18, 0);
      await tab.close();
    }, 120_000);
  }

  test("schedule.day-scroll.32: with the band folded, the head and its line stand at every frame, through a second day pressed before the first is read", async () => {
    const tab = await openList(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const before = await seen(tab);
    expect(before.line).not.toBeNull();
    await watch(tab);
    await pressAt(tab, DAY("2026-12-02"));
    await wait(700);
    await pressAt(tab, DAY(TOMORROW));
    await wait(700);
    await keep(tab, "day-384-unread-folded");
    const more = `(() => { const press = document.querySelector("[data-slot=band-line] button"); return { inert: press.inert, dim: getComputedStyle(press.lastElementChild).opacity }; })()`;
    expect(await tab.evaluate(more)).toEqual({ inert: true, dim: "0.5" });
    await dayShown(tab, TOMORROW);
    expect(await tab.evaluate(more)).toEqual({ inert: false, dim: "1" });
    const passing = await framesOf(tab, "12월 2일");
    const frames = await framesOf(tab, "12월 1일");
    for (const each of [passing, frames]) {
      stand(each, "week", before.week);
      stand(each, "date", before.date);
      stand(each, "choice", before.choice);
      expect(each.every(({ line }) => line !== null)).toBe(true);
      expect(placesOf(each, "line")).toHaveLength(1);
    }
    for (const { chosen } of passing) expect(chosen).toMatch(/^12월 2일/);
    for (const { chosen } of frames) expect(chosen).toMatch(/^12월 1일/);
    expect(placesOf(passing, "axis")).toHaveLength(0);
    expect(placesOf(frames, "axis")).toHaveLength(1);
    expect((await hourLine(tab, 8)) - ((await seen(tab)).line?.bottom ?? 0)).toBeCloseTo(18, 0);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.32: with the head gone by, its name says the new day and the line over the hours stands at every frame, and nothing of the head comes in", async () => {
    const tab = await openTimetable(lab!, 384, 778, `${dayWorld()}${LATE}`);
    const before = await seen(tab);
    if (before.passed === null) throw new Error("the line over the hours");
    await watch(tab);
    await tab.evaluate(`${DAY(TOMORROW)}.click()`);
    await wait(700);
    await keep(tab, "day-384-unread-gone-by");
    await dayShown(tab, TOMORROW);
    const frames = await framesOf(tab, "12월 1일");
    stand(frames, "passed", before.passed.top);
    for (const { title } of frames) expect(title).toBe("첫째 주 · 1일 화");
    for (const at of placesOf(frames, "choice")) expect(at).toBeLessThan(before.view.top - 40);
    expect(placesOf(frames, "axis")).toHaveLength(1);
    await tab.close();
  }, 120_000);

  /** The view pressed in the head, so the band is folded, and then the hours scrolled until the head has gone by. */
  const foldAndPass = async (tab: Tab): Promise<void> => {
    await scrollTo(tab, 0);
    await pressAt(tab, VIEW("목록"));
    await settled(tab);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const { line, top } = await seen(tab);
    expect(line).not.toBeNull();
    await scrollTo(tab, top + 450);
    expect((await seen(tab)).passed).not.toBeNull();
  };
  const atHour = async (tab: Tab, hour: number): Promise<void> => {
    const { passed, view, dateEnd } = await seen(tab);
    expect(dateEnd).toBeLessThan(view.top);
    expect(passed?.top ?? 0).toBeCloseTo(view.top, 0);
    expect((await hourLine(tab, hour)) - (passed?.bottom ?? 0)).toBeCloseTo(18, 0);
  };

  test("schedule.day-scroll.32: from today with its band folded and its head gone by, the day opens on the hour before its first plan, once, and today opened from it on the hour before now", async () => {
    const tab = await openTimetable(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await foldAndPass(tab);
    const before = await seen(tab);
    await watch(tab);
    await tab.evaluate(`${DAY(TOMORROW)}.click()`);
    await dayShown(tab, TOMORROW);
    await wait(2000);
    const frames = await framesOf(tab, "12월 1일");
    stand(frames, "passed", before.passed?.top ?? 0);
    expect(placesOf(frames, "axis")).toHaveLength(1);
    await atHour(tab, 8);
    await tab.evaluate("window.__late = 0");
    await foldAndPass(tab);
    await tab.evaluate(`${DAY(TODAY)}.click()`);
    await dayShown(tab, TODAY);
    await atHour(tab, 13);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.32: from today with its band folded and its head gone by, a day with no plan at a time opens at its top with the band open", async () => {
    const tab = await openTimetable(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await foldAndPass(tab);
    await tab.evaluate(`window.__late = 1500; ${DAY("2026-12-02")}.click()`);
    await dayShown(tab, "2026-12-02");
    const { top, week, bar, line, band } = await seen(tab);
    expect(top).toBe(0);
    expect(week).toBeCloseTo(bar, 0);
    expect(line).toBeNull();
    expect(band).not.toBeNull();
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.21: with no connection and nothing kept of the day, the week, the date and one error", () => {
  test("schedule.day-scroll.21: the day pressed says once that it could not be read, under the date, with a way to try again", async () => {
    const tab = await openTimetable(lab!, 384, 778, `${dayWorld()}${LATE}`);
    await scrollTo(tab, 0);
    await tab.evaluate("window.__down = true");
    await tab.offline(true);
    await pressAt(tab, DAY("2026-12-04"));
    await untilTrue(
      tab,
      `[...document.querySelectorAll("main button")].some((each) => each.textContent.trim() === "다시 불러오기")`,
      30_000,
    );
    await settled(tab);
    await keep(tab, "day-384-no-connection");
    const { week, date, bar } = await seen(tab);
    expect(week).toBeCloseTo(bar, 0);
    const again = await boxOf(
      tab,
      `[...document.querySelectorAll("main button")].find((each) => each.textContent.trim() === "다시 불러오기")`,
    );
    expect(again?.top ?? 0).toBeGreaterThan(date);
    expect(await tab.evaluate(`document.querySelector("[data-slot=time-axis]") === null`)).toBe(
      true,
    );
    await tab.offline(false);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.22: the browser says late that the app can be installed", () => {
  test("schedule.day-scroll.22: no guide comes into the day that is open, another day or the other view; the next opening of the day has it at its end", async () => {
    const tab = await openList(lab!, 384, 778, `${dayWorld()}${WATCH}`);
    await wait(500);
    await tab.evaluate(
      `window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }))`,
    );
    await wait(500);
    await pressAt(tab, DAY(TOMORROW));
    await dayShown(tab, TOMORROW);
    expect(placesOf(await tab.evaluate("window.__frames"), "guide")).toEqual([]);
    await tab.evaluate(
      `[...document.querySelectorAll("nav a, nav button")].find((each) => each.textContent.trim() === "할 일").click()`,
    );
    await untilTrue(tab, `document.querySelector("[data-slot=someday-rows]") !== null`);
    await tab.evaluate(
      `[...document.querySelectorAll("nav a, nav button")].find((each) => each.textContent.trim() === "하루").click()`,
    );
    await dayShown(tab, TOMORROW);
    await keep(tab, "day-384-guide-next");
    expect(await boxOf(tab, GUIDE)).not.toBeNull();
    await tab.close();
  }, 120_000);
});
