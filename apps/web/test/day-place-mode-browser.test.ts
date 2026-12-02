/**
 * `날짜에 놓기` beside the day (1440px, a real Chrome over the mock server): a row of 언젠가 pressed is in hand, and the
 * places it can be put on are pressed. The days of the week strip are places (the dashed line of the small month's days,
 * the row on the day with no time), an hour of the axis says where it would put the row and puts it at that hour, the line
 * that says what to do moves nothing of the day, and the label of now is not seen through an outline. jsdom has no layout:
 * boxes, outlines and what is under a point are asked here (critic 2026.12.01-5 C-1, C-3, C-5, C-12).
 */
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, SHOWS_TIMETABLE, untilTrue, type DayLab } from "./support/day-lab.ts";
import { boxOf, centre, hold, keep, LIST_READY, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";
import { holdPagesAt } from "./support/test-clock.ts";

let lab: DayLab | undefined;
let release: (() => void) | undefined;
beforeEach(async () => {
  /* a Tuesday morning: the week of the strip has days to come, and the line of now is not where the hours are asked */
  release = holdPagesAt("2026-12-01T10:00:00+09:00");
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.quit();
  release?.();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const SIDE_ROW = `document.querySelector("[data-slot=side-rows] [data-slot=side-row]")`;
const SIDE_READY = `document.querySelectorAll('[data-slot=side-rows] [data-slot=side-row]').length > 0`;
const STRIP = `document.querySelector("[role=group][aria-label='이번 주']")`;
/** The day of the strip two days on (the Thursday of the pinned week), and the toast that says a row was put on it. */
const THURSDAY = `${STRIP}.querySelector("[data-place-day='2026-12-03']")`;

const openList = (): Promise<Tab> =>
  lab!.openWhen("/day", 1440, 900, `${LIST_READY} && ${SIDE_READY}`, LIST);

/** The first row of 언젠가 is pressed: it is in hand. */
const takeInHand = async (tab: Tab): Promise<string> => {
  const [carried] = await tab.evaluate<ReadonlyArray<string>>(
    `[...document.querySelectorAll("[data-slot=side-rows] > [data-slot=reorder-row]")].map((row) => row.dataset.name)`,
  );
  if (carried === undefined) throw new Error("a row of 언젠가");
  const at = await centre(tab, SIDE_ROW);
  await tab.click(at.x, at.y);
  await untilTrue(tab, `${SIDE_ROW}.getAttribute("aria-pressed") === "true"`);
  return carried;
};

/** How many rows 언젠가 has: the one that was put leaves it (after its leaving is drawn). */
const SIDE_ROWS = `document.querySelectorAll("[data-slot=side-rows] > [data-slot=reorder-row]").length`;

interface Line {
  readonly style: string;
  readonly width: string;
  readonly offset: string;
}

const outlineOf = (tab: Tab, find: string): Promise<Line> =>
  tab.evaluate<Line>(
    `(() => { const style = getComputedStyle(${find}); return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset }; })()`,
  );

describe("the week strip while a to-do is in hand or carried (C-1)", () => {
  test("with a to-do in hand a day to come is `에 놓기`, and a press puts the to-do on it with no time (C-1)", async () => {
    const tab = await openList();
    const before = await tab.evaluate<number>(SIDE_ROWS);
    await takeInHand(tab);
    await untilTrue(tab, `${THURSDAY}.getAttribute("aria-label").endsWith("에 놓기")`);
    expect(await tab.evaluate<string>(`${THURSDAY}.getAttribute("aria-label")`)).toBe(
      "12월 3일 목요일에 놓기",
    );
    /* a day that has gone by is no place, as it is not in the small month: it still opens that day */
    expect(
      await tab.evaluate<string>(
        `${STRIP}.querySelector("[data-date], button").getAttribute("aria-label")`,
      ),
    ).not.toContain("에 놓기");
    await keep(tab, "day-list-1440-held-strip");
    const at = await centre(tab, THURSDAY, false);
    await tab.click(at.x, at.y);
    await untilTrue(tab, `document.body.innerText.includes("12/3 목에 놓았어요")`);
    await untilTrue(tab, `document.querySelector("[data-slot=held-line]") === null`);
    await untilTrue(tab, `${SIDE_ROWS} === ${before - 1}`);
    /* the day shown is the same one: it was a put, not a visit */
    expect(await tab.evaluate<string>(`location.pathname`)).toBe("/day");
    await tab.close();
  }, 120_000);

  test("a row carried over a day of the strip outlines it with the dashed line of the small month and is put on that day when let go (C-1)", async () => {
    const tab = await openList();
    const before = await tab.evaluate<number>(SIDE_ROWS);
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=side-rows] [data-slot=row-grip]")`,
    );
    const over = await centre(tab, THURSDAY, false);
    await hold(tab, from, over);
    await untilTrue(tab, `${THURSDAY}.hasAttribute("data-drop-over")`);
    /* the rule of `DayCell`'s `dropOver`: 2px dashed, inside the edge of a day that is not the chosen one */
    expect(await outlineOf(tab, THURSDAY)).toEqual({
      style: "dashed",
      width: "2px",
      offset: "-2px",
    });
    /* and inside the solid line of the chosen day */
    const chosen = `${STRIP}.querySelector("[aria-current=date]")`;
    expect(await tab.evaluate<boolean>(`${chosen}.hasAttribute("data-drop-over")`)).toBe(false);
    await keep(tab, "day-list-1440-carry-strip");
    await tab.touch("touchEnd", over.x, over.y);
    await untilTrue(tab, `document.body.innerText.includes("12/3 목에 놓았어요")`);
    await untilTrue(tab, `document.querySelector("[data-drop-over]") === null`);
    await untilTrue(tab, `${SIDE_ROWS} === ${before - 1}`);
    await tab.close();
  }, 120_000);
});

describe("the hours of the axis while a to-do is in hand (C-3)", () => {
  /** The place of the first free hour from 6 to 11 in the morning: the index among the axis's places and its name. */
  const FREE = `(() => {
    const axis = document.querySelector("[data-slot=time-axis]");
    const blocks = [...axis.querySelectorAll("ul > li")].map((block) => block.getBoundingClientRect());
    const places = [...axis.querySelectorAll(":scope > [data-slot=pressable]")];
    return places.findIndex((place) => {
      const box = place.getBoundingClientRect();
      return /^오전 (6|7|8|9|10|11)시/.test(place.getAttribute("aria-label")) && !blocks.some((block) => block.top < box.bottom + 56 && box.top - 56 < block.bottom);
    });
  })()`;
  const PLACE = (index: number) =>
    `document.querySelectorAll("[data-slot=time-axis] > [data-slot=pressable]")[${index}]`;

  test("the hour pointed at is outlined with the time it would be put at, named `에 놓기`, and a press puts the to-do at that hour (C-3)", async () => {
    const tab = await lab!.openWhen(
      "/day",
      1440,
      900,
      `document.querySelector('[data-slot=time-axis]') !== null && ${SIDE_READY}`,
      SHOWS_TIMETABLE,
    );
    await takeInHand(tab);
    const index = await tab.evaluate<number>(FREE);
    expect(index).toBeGreaterThanOrEqual(0);
    const place = PLACE(index);
    const name = await tab.evaluate<string>(`${place}.getAttribute("aria-label")`);
    /* `오전 9시에 놓기`: it says what a press does, not `비어 있음, 일정 넣기` */
    expect(name).toMatch(/^오전 \d+시에 놓기$/);
    const [, meridiem, hour] = /^(오전|오후) (\d+)시/.exec(name) ?? [];
    const at = await centre(tab, place);
    await tab.mouse("mouseMoved", at.x, at.y);
    await untilTrue(tab, `document.querySelector("[data-slot=drop-ghost]") !== null`);
    expect(
      await tab.evaluate<string>(`document.querySelector("[data-slot=drop-ghost]").textContent`),
    ).toBe(`${meridiem} ${hour}:00에 놓기`);
    /* the same dashed outline as a row carried over the hours, standing in the hour that is pointed at */
    const ghost = await boxOf(tab, `document.querySelector("[data-slot=drop-ghost]")`);
    const hourBox = await boxOf(tab, place);
    if (ghost === null || hourBox === null) throw new Error("the outline and the hour");
    expect(Math.abs(ghost.top - (hourBox.top + 2))).toBeLessThan(1.5);
    expect(
      await tab.evaluate<string>(
        `getComputedStyle(document.querySelector("[data-slot=drop-ghost]")).borderStyle`,
      ),
    ).toBe("dashed");
    await keep(tab, "day-hours-1440-held-hover");
    /* the focus says it as the pointer does */
    await tab.mouse("mouseMoved", 5, 5);
    await untilTrue(tab, `document.querySelector("[data-slot=drop-ghost]") === null`);
    await tab.evaluate(`${place}.focus()`);
    await untilTrue(tab, `document.querySelector("[data-slot=drop-ghost]") !== null`);
    /* a press is at the hour, not at the half hour that the middle of the place was */
    await tab.click(at.x, at.y);
    await untilTrue(
      tab,
      `document.body.innerText.includes(${JSON.stringify(`${meridiem} ${hour}:00에 놓았어요`)})`,
    );
    await tab.close();
  }, 120_000);
});

describe("the line that says what to do while a to-do is in hand (C-5)", () => {
  test("it is one line of 44px with no ground that moves nothing of the day, and the row in hand has all four sides of its line (C-5)", async () => {
    const tab = await openList();
    const first = `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row]")`;
    const scroller = `document.querySelector("[data-slot=day-scroll]")`;
    const routines = `document.querySelector("[data-slot=routine-strip]") ?? ${first}`;
    const rowBefore = await boxOf(tab, first);
    const scrollBefore = await boxOf(tab, scroller);
    const routinesBefore = await boxOf(tab, routines);
    await takeInHand(tab);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=held-line]")?.getBoundingClientRect().height >= 44`,
    );
    await wait(400);
    /* nothing of the day moved: its rows, its routines and the top of what scrolls stand where they stood */
    const rowAfter = await boxOf(tab, first);
    const scrollAfter = await boxOf(tab, scroller);
    const routinesAfter = await boxOf(tab, routines);
    if (rowBefore === null || rowAfter === null) throw new Error("the first row of the day");
    expect(Math.abs(rowAfter.top - rowBefore.top)).toBeLessThan(1);
    expect(Math.abs((scrollAfter?.top ?? 0) - (scrollBefore?.top ?? 0))).toBeLessThan(1);
    expect(Math.abs((routinesAfter?.top ?? 0) - (routinesBefore?.top ?? 0))).toBeLessThan(1);
    /* one line, words and `그만두기`, with no card face, no shadow and no tint */
    const line = await tab.evaluate<{
      height: number;
      image: string;
      shadow: string;
      color: string;
      words: string;
    }>(
      `(() => { const line = document.querySelector("[data-slot=held-line]"); const style = getComputedStyle(line); return { height: line.getBoundingClientRect().height, image: style.backgroundImage, shadow: style.boxShadow, color: style.backgroundColor, words: line.innerText }; })()`,
    );
    expect(Math.round(line.height)).toBe(44);
    expect(line.image).toBe("none");
    expect(line.shadow).toBe("none");
    expect(line.color).toBe("rgba(0, 0, 0, 0)");
    expect(line.words).toContain("그만두기");
    expect(
      await tab.evaluate<boolean>(`document.querySelector("[data-slot=alert]") === null`),
    ).toBe(true);
    /* the row in hand: its line is inside its own box, so the row under it cannot cover its lower side */
    const sides = await tab.evaluate<{ inside: boolean; covered: boolean }>(
      `(() => { const row = ${SIDE_ROW}.closest("[data-slot=reorder-row]"); const box = row.getBoundingClientRect(); const shadows = getComputedStyle(row).boxShadow.split(/,(?![^(]*\\))/).map((each) => each.trim()).filter((each) => each !== "none"); const under = document.elementFromPoint(box.left + box.width / 2, box.bottom - 1); return { inside: shadows.length > 0 && shadows.every((each) => each.includes("inset")), covered: !row.contains(under) }; })()`,
    );
    expect(sides.inside).toBe(true);
    expect(sides.covered).toBe(false);
    await keep(tab, "day-list-1440-held-line");
    /* put: the line goes at the foot and still nothing of the day moves */
    const end = await centre(tab, `document.querySelector("[data-slot=drop-end]")`);
    await tab.click(end.x, end.y);
    await untilTrue(tab, `document.querySelector("[data-slot=held-line]") === null`);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.51: a toast and the line of a to-do in hand (J-6)", () => {
  test("schedule.list-order.51: a to-do taken in hand while a toast is up has its line and 그만두기 clear of the toast, which stands on the line", async () => {
    const tab = await openList();
    /* a toast: the first row is put on Thursday */
    await takeInHand(tab);
    await untilTrue(tab, `${THURSDAY}.getAttribute("aria-label").endsWith("에 놓기")`);
    const thursday = await centre(tab, THURSDAY, false);
    await tab.click(thursday.x, thursday.y);
    await untilTrue(tab, `document.body.innerText.includes("12/3 목에 놓았어요")`);
    await untilTrue(tab, `document.querySelector("[data-slot=held-line]") === null`);
    /* with the toast still up, the next row is taken in hand */
    await takeInHand(tab);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=held-line]")?.getBoundingClientRect().height >= 44`,
    );
    await wait(400);
    const toast = `[...document.querySelectorAll("[data-top-layer] [role=status]")].find((each) => each.textContent.includes("놓았어요"))`;
    const toastBox = await boxOf(tab, toast);
    const line = await boxOf(tab, `document.querySelector("[data-slot=held-line]")`);
    if (toastBox === null || line === null) throw new Error("the toast and the line");
    await keep(tab, "day-list-1440-held-toast");
    expect(toastBox.bottom).toBeLessThanOrEqual(line.top + 0.5);
    /* what is under the middle of `그만두기` is `그만두기` */
    const cancelled = await tab.evaluate<boolean>(
      `(() => { const button = [...document.querySelectorAll("[data-slot=held-line] button")].find((each) => each.textContent === "그만두기"); const box = button.getBoundingClientRect(); return button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)); })()`,
    );
    expect(cancelled).toBe(true);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.56: 끝에 놓기 after the last row (C-5)", () => {
  test("schedule.list-order.56: with the last row near the foot of what is seen, a to-do taken in hand has 끝에 놓기 standing after the last row, both in sight and neither over the other", async () => {
    const tab = await lab!.openWhen("/day", 1440, 640, `${LIST_READY} && ${SIDE_READY}`, LIST);
    const scroller = `document.querySelector("[data-slot=day-scroll]")`;
    const last = `[...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")].at(-1)`;
    /* the day is scrolled so its last row ends 80px above the foot of what is seen: the room under it is less than the line and the place together */
    await tab.evaluate(
      `(() => { const scroller = ${scroller}; scroller.scrollTop += ${last}.getBoundingClientRect().bottom - (scroller.getBoundingClientRect().bottom - 80); })()`,
    );
    await wait(300);
    const room = await tab.evaluate<number>(
      `${scroller}.getBoundingClientRect().bottom - ${last}.getBoundingClientRect().bottom`,
    );
    expect(Math.abs(room - 80)).toBeLessThan(2);
    const at = await centre(tab, SIDE_ROW, false);
    await tab.click(at.x, at.y);
    await untilTrue(tab, `${SIDE_ROW}.getAttribute("aria-pressed") === "true"`);
    await wait(600);
    const row = await boxOf(tab, last);
    const end = await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`);
    const seen = await boxOf(tab, scroller);
    if (row === null || end === null || seen === null)
      throw new Error("the row, the place, the day");
    await keep(tab, "day-list-1440-held-end");
    expect(end.top).toBeGreaterThanOrEqual(row.bottom - 0.5);
    expect(row.top).toBeGreaterThanOrEqual(seen.top);
    expect(end.bottom).toBeLessThanOrEqual(seen.bottom + 0.5);
    await tab.close();
  }, 120_000);
});

describe("the label of now under an outline (C-12)", () => {
  test("a row carried over the hour of now takes the label of now down, and it comes back when the row is over another hour (C-12)", async () => {
    release?.();
    /* nine in the evening: the hour of now is one the place column's hours show (the axis opens an hour before now) */
    release = holdPagesAt("2026-12-01T21:10:00+09:00");
    const tab = await lab!.openSomeday(1440, 900);
    const pill = `document.querySelector("[data-slot=now-pill]")`;
    const grip = `document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]")`;
    const hours = `[...document.querySelectorAll("[data-slot=time-axis] > [data-slot=pressable]")]`;
    const nowHour = await centre(
      tab,
      `${hours}.find((place) => place.getAttribute("aria-label").startsWith("오후 9시"))`,
    );
    const from = await centre(tab, grip, false);
    /* the outline stands on the quarter of an hour the finger is at: near the top of the hour it is the hour's own, over the label of now (21:10) */
    const over = { x: nowHour.x, y: nowHour.y - 20 };
    const opacity = (): Promise<string> =>
      tab.evaluate<string>(`getComputedStyle(${pill}).opacity`);
    expect(await opacity()).toBe("1");
    await hold(tab, from, over);
    await untilTrue(tab, `document.querySelector("[data-slot=drop-ghost]") !== null`);
    await wait(300);
    expect(await opacity()).toBe("0");
    await keep(tab, "place-hours-1440-carry-now");
    /* two hours up the axis: the outline is not over the label any more, and the label is back */
    await tab.touch("touchMove", over.x, over.y - 56 * 2);
    await wait(300);
    expect(await opacity()).toBe("1");
    await tab.touch("touchEnd", over.x, over.y - 56 * 2);
    await tab.close();
  }, 120_000);
});
