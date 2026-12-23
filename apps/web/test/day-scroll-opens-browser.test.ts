/**
 * Where the day opens, by the way it was opened, and where it stands when the person comes back to it, in a real Chrome over
 * the mock server at 384×778.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  DAY,
  dayShown,
  dayWorld,
  hourLine,
  openList,
  openTimetable,
  pressAt,
  SCROLL,
  scrollTo,
  seen,
  settled,
  TAB,
  TODAY,
  TOMORROW,
  VIEW,
} from "./support/day-scroll.ts";
import { rest, wait } from "./support/list-order.ts";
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

/** Tomorrow has more on it than a screen holds, so it can be scrolled. */
const long = (): string =>
  `${dayWorld(9)}{ const key = "nabom.mock.db.v3"; const db = JSON.parse(localStorage.getItem(key)); if (db.items.every((item) => item.title !== "내일 1")) { const like = db.items.find((item) => item.title === "긴 하루 01"); for (let at = 1; at <= 9; at += 1) db.items.push({ ...like, id: like.id.slice(0, -4) + (9500 + at), chainRoot: like.id.slice(0, -4) + (9500 + at), title: "내일 " + at, chainRootOn: "${TOMORROW}", placement: { kind: "date", on: "${TOMORROW}" } }); localStorage.setItem(key, JSON.stringify(db)); } }`;

const openDay = (view: "list" | "timetable", path = "/day"): Promise<Tab> =>
  (view === "list" ? openList : openTimetable)(lab!, 384, 778, long(), path);

/** The place the list opens at: the day's top. */
const atTop = async (tab: Tab): Promise<void> => {
  const { top, week, bar } = await seen(tab);
  expect(top).toBe(0);
  expect(week).toBeCloseTo(bar, 0);
};

/** The place the hours open at: the head gone by, and `hour` under the line that stands over them, its name whole. */
const atHour = async (tab: Tab, hour: number): Promise<void> => {
  const { passed, dateEnd, view } = await seen(tab);
  expect(dateEnd).toBeLessThan(view.top);
  expect(passed?.top ?? 0).toBeCloseTo(view.top, 0);
  expect((await hourLine(tab, hour)) - (passed?.bottom ?? 0)).toBeCloseTo(18, 0);
};

/** The same place under a head that was seen as the day was opened: the head whole, and `hour` under the line the band is folded to. */
const atHourUnderHead = async (tab: Tab, hour: number): Promise<void> => {
  const { week, bar, line } = await seen(tab);
  expect(week).toBeCloseTo(bar, 0);
  expect((await hourLine(tab, hour)) - (line?.bottom ?? 0)).toBeCloseTo(18, 0);
};

const goTo = async (tab: Tab, name: string, ready: string): Promise<void> => {
  await pressAt(tab, TAB(name));
  await untilTrue(tab, ready);
};
const TODO = `document.querySelector("[data-slot=someday-rows]") !== null`;

describe("schedule.day-scroll.05: every way that opens a day anew opens it at its own place", () => {
  test("schedule.day-scroll.05: the list opens at the day's top: the app, a day of the week, `‹ ›`, `오늘`, a day of the calendar", async () => {
    const tab = await openDay("list");
    await atTop(tab);
    await scrollTo(tab, 40);
    await pressAt(tab, DAY(TOMORROW));
    await dayShown(tab, TOMORROW);
    await atTop(tab);
    await scrollTo(tab, 300);
    await tab.evaluate(`document.querySelector("main [aria-label='다음 주']").click()`);
    await dayShown(tab, "2026-12-08");
    await atTop(tab);
    await tab.evaluate(
      `[...document.querySelectorAll("main [data-slot=app-bar] button")].find((each) => each.textContent.trim() === "오늘").click()`,
    );
    await dayShown(tab, TODAY);
    await atTop(tab);
    await scrollTo(tab, 300);
    await goTo(
      tab,
      "캘린더",
      `document.querySelector("[role=group][aria-label$='캘린더'] [aria-label*='11월 30일']") !== null`,
    );
    await wait(800);
    await tab.evaluate(
      `document.querySelector("[role=group][aria-label$='캘린더'] [aria-label*='11월 30일']").click()`,
    );
    await dayShown(tab, TODAY);
    await atTop(tab);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.05: the hours open an hour before now on today, an hour before the first plan on another day, at the top on a day with none at a time, by the week's days, `다음 날 보기` and `오늘`; under the head when it was seen", async () => {
    const tab = await openDay("timetable");
    await atHour(tab, 13);
    await scrollTo(tab, 100_000);
    await pressAt(tab, `document.querySelector("[data-slot=next-day]")`);
    await dayShown(tab, TOMORROW);
    await atHour(tab, 8);
    await pressAt(tab, `document.querySelector("main h1 button")`);
    await untilTrue(tab, `${SCROLL}.scrollTop === 0`);
    await settled(tab);
    await pressAt(tab, DAY("2026-12-02"));
    await dayShown(tab, "2026-12-02");
    await atTop(tab);
    expect((await seen(tab)).band).not.toBeNull();
    await tab.evaluate(
      `[...document.querySelectorAll("main [data-slot=app-bar] button")].find((each) => each.textContent.trim() === "오늘").click()`,
    );
    await dayShown(tab, TODAY);
    await atHourUnderHead(tab, 13);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.05: the app opened again (a reload) is an opening, not a coming back", async () => {
    const tab = await openDay("list");
    await scrollTo(tab, 300);
    await tab.reload();
    await dayShown(tab, TODAY);
    await atTop(tab);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.06: a day that is come back to stands as it was left", () => {
  for (const view of ["list", "timetable"] as const) {
    test(`schedule.day-scroll.06: the ${view} is where it was once a plan or the look back is closed, and when another tab was looked at`, async () => {
      const tab = await openDay(view);
      const row =
        view === "list"
          ? `[...document.querySelectorAll("[data-slot=list-rows] button")].find((each) => each.getAttribute("aria-label") === "저녁 약속 상세" || each.textContent.startsWith("저녁 약속"))`
          : `[...document.querySelectorAll("[data-slot=time-block] button")].find((each) => each.textContent.includes("저녁 약속"))`;
      await tab.evaluate(`${row}.scrollIntoView({ block: "center" })`);
      await settled(tab);
      const left = await seen(tab);
      expect(left.top).toBeGreaterThan(200);
      await tab.evaluate(`${row}.click()`);
      await untilTrue(tab, `location.pathname.includes("/items/")`);
      await wait(600);
      await tab.evaluate("history.back()");
      await untilTrue(tab, `!location.pathname.includes("/items/") && ${SCROLL}.clientHeight > 0`);
      await settled(tab);
      expect(await seen(tab)).toEqual(left);
      /* the look back is over the day, by its address, as its door goes: today's emotion is left, so it opens at its card, whose `닫기` is at the foot */
      const close = `[...document.querySelectorAll("[data-scroll-restoration-id=page] button")].find((each) => each.textContent.trim() === "닫기")`;
      await tab.evaluate(
        `[...document.querySelectorAll("main button")].find((each) => each.textContent.includes("돌아보기")).click()`,
      );
      await untilTrue(tab, `location.pathname.endsWith("/review") && ${close} !== undefined`);
      await wait(600);
      await tab.evaluate(`${close}.click()`);
      await untilTrue(tab, `!location.pathname.endsWith("/review")`);
      await wait(600);
      await rest(tab);
      expect(await seen(tab)).toEqual(left);
      await goTo(tab, "할 일", TODO);
      await goTo(tab, "하루", `${SCROLL} !== null`);
      await dayShown(tab, TODAY);
      expect(await seen(tab)).toEqual(left);
      await tab.close();
    }, 120_000);
  }

  test("schedule.day-scroll.06: a day that ends sooner than its head was held keeps the room under it", async () => {
    const tab = await openTimetable(lab!, 384, 778, dayWorld(), `/day/${TOMORROW}`);
    await scrollTo(tab, 0);
    await pressAt(tab, VIEW("목록"));
    await settled(tab);
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    await scrollTo(tab, (await seen(tab)).top + 60);
    await pressAt(tab, VIEW("목록"));
    await settled(tab);
    const held = await seen(tab);
    expect(held.top).toBe(60);
    await goTo(tab, "할 일", TODO);
    await goTo(tab, "하루", `${SCROLL} !== null`);
    await dayShown(tab, TOMORROW);
    expect(await seen(tab)).toEqual(held);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.06: the band folded by a press, and opened from its line, is folded or open as it was left", async () => {
    const tab = await openDay("list");
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const folded = await seen(tab);
    expect(folded.line).not.toBeNull();
    await goTo(tab, "할 일", TODO);
    await goTo(tab, "하루", `${SCROLL} !== null`);
    await dayShown(tab, TODAY);
    expect(await seen(tab)).toEqual(folded);
    await pressAt(tab, `document.querySelector("[data-slot=band-line] button")`);
    await settled(tab);
    const open = await seen(tab);
    expect(open.line).toBeNull();
    await goTo(tab, "할 일", TODO);
    await goTo(tab, "하루", `${SCROLL} !== null`);
    await dayShown(tab, TODAY);
    expect(await seen(tab)).toEqual(open);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.07: a day scrolled before and opened anew keeps nothing of where it was", () => {
  for (const view of ["list", "timetable"] as const) {
    test(`schedule.day-scroll.07: the ${view} of today, scrolled, left for tomorrow by the week's days and opened by them again, is at its own place`, async () => {
      const tab = await openDay(view);
      await scrollTo(tab, view === "list" ? 400 : 1300);
      await tab.evaluate(`${DAY(TOMORROW)}.click()`);
      await dayShown(tab, TOMORROW);
      if (view === "list") await atTop(tab);
      else await atHour(tab, 8);
      await scrollTo(tab, 250);
      await tab.evaluate(`${DAY(TODAY)}.click()`);
      await dayShown(tab, TODAY);
      if (view === "list") await atTop(tab);
      else await atHour(tab, 13);
      await tab.close();
    }, 120_000);
  }
});

/** The reads of the server answer `window.__late` ms late. */
const LATE = `(() => { const real = window.fetch.bind(window); window.fetch = async (input, init) => { const url = new URL(input instanceof Request ? input.url : String(input), location.href); if (url.pathname.includes("/v1/") && window.__late > 0) await new Promise((done) => setTimeout(done, window.__late)); return real(input, init); }; })();`;

describe("schedule.day-scroll.31: a day pressed in the week's days that scroll with the hours keeps the focus on the day that is open", () => {
  test("schedule.day-scroll.31: by a key, the focus is on the day pressed once it is in its place; by the mouse it draws no ring", async () => {
    const tab = await openDay("timetable");
    const chosen = `document.querySelector("main [role=group] [aria-current=date]")`;
    const focus = (): Promise<{ chosen: boolean; ring: boolean; on: string }> =>
      tab.evaluate(
        `(() => { const at = document.activeElement; return { chosen: at === ${chosen}, ring: at.matches(":focus-visible"), on: at.getAttribute("aria-label") ?? at.tagName }; })()`,
      );
    await scrollTo(tab, 0);
    await tab.evaluate(`${DAY(TOMORROW)}.focus({ preventScroll: true })`);
    await tab.key("Enter");
    await dayShown(tab, TOMORROW);
    await atHourUnderHead(tab, 8);
    expect(await focus()).toMatchObject({ chosen: true });
    await scrollTo(tab, 100_000);
    await tab.evaluate(
      `document.querySelector("[data-slot=next-day]").focus({ preventScroll: true })`,
    );
    await tab.key("Enter");
    await dayShown(tab, "2026-12-02");
    expect(await focus()).toMatchObject({ chosen: true });
    await scrollTo(tab, 0);
    await pressAt(tab, DAY(TODAY));
    await dayShown(tab, TODAY);
    await atHourUnderHead(tab, 13);
    expect(await focus()).toMatchObject({ ring: false });
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.29: a day come back to before the one pressed after it is read", () => {
  test("schedule.day-scroll.29: the timetable of today, left for a day that is still read and opened again, opens on its hour and not at the top", async () => {
    const tab = await openTimetable(lab!, 384, 778, `${long()}${LATE}`);
    await atHour(tab, 13);
    await tab.evaluate("window.__late = 3000");
    await tab.evaluate(`${DAY(TOMORROW)}.click()`);
    await untilTrue(tab, `document.querySelector("main h2").textContent.startsWith("12월 1일")`);
    await wait(300);
    expect(await tab.evaluate(`${SCROLL}.getAttribute("aria-busy")`)).toBe("true");
    await tab.evaluate(`${DAY(TODAY)}.click()`);
    await dayShown(tab, TODAY);
    await atHour(tab, 13);
    await tab.close();
  }, 120_000);
});

describe("schedule.day-scroll.25: the lit `하루` pressed again", () => {
  test("schedule.day-scroll.25: pressed where today stands at its top already, folded, a plan opened and closed and another tab looked at come back to the same place", async () => {
    const tab = await openDay("list");
    await pressAt(tab, VIEW("시간표"));
    await settled(tab);
    const folded = await seen(tab);
    expect(folded.line).not.toBeNull();
    await pressAt(tab, TAB("하루"));
    await settled(tab);
    expect(await seen(tab)).toEqual(folded);
    await tab.evaluate(
      `[...document.querySelectorAll("[data-slot=time-block] button")].find((each) => each.textContent.includes("은행 상담")).click()`,
    );
    await untilTrue(tab, `location.pathname.includes("/items/")`);
    await wait(600);
    await tab.evaluate("history.back()");
    await untilTrue(tab, `!location.pathname.includes("/items/") && ${SCROLL}.clientHeight > 0`);
    await settled(tab);
    expect(await seen(tab)).toEqual(folded);
    await pressAt(tab, TAB("하루"));
    await settled(tab);
    await goTo(tab, "할 일", TODO);
    await goTo(tab, "하루", `${SCROLL} !== null`);
    await dayShown(tab, TODAY);
    expect(await seen(tab)).toEqual(folded);
    await tab.close();
  }, 120_000);

  test("schedule.day-scroll.25: today at the address of its date, scrolled, goes to its top and stays there", async () => {
    for (const view of ["list", "timetable"] as const) {
      const tab = await openDay(view, `/day/${TODAY}`);
      await scrollTo(tab, 400);
      await pressAt(tab, TAB("하루"));
      await untilTrue(tab, `location.pathname === "/day" && ${SCROLL}.scrollTop === 0`);
      await wait(800);
      await atTop(tab);
      await tab.close();
      await lab!.fresh();
    }
  }, 120_000);

  for (const view of ["list", "timetable"] as const) {
    test(`schedule.day-scroll.25: from another day it opens today anew in the ${view}, and today goes back to its top`, async () => {
      const tab = await openDay(view);
      await scrollTo(tab, 350);
      await tab.evaluate(`${DAY(TOMORROW)}.click()`);
      await dayShown(tab, TOMORROW);
      await scrollTo(tab, 300);
      await pressAt(tab, TAB("하루"));
      await dayShown(tab, TODAY);
      expect(await tab.evaluate("location.pathname")).toBe("/day");
      if (view === "list") await atTop(tab);
      else await atHour(tab, 13);
      await scrollTo(tab, 700);
      await pressAt(tab, TAB("하루"));
      await untilTrue(tab, `${SCROLL}.scrollTop === 0`);
      await settled(tab);
      await atTop(tab);
      await tab.close();
    }, 120_000);
  }
});
