/**
 * A row of 언젠가 carried beside the day and let go on the band of what has no time (the day as its hours), in a real Chrome
 * over the mock server: the band folded to three rows (`N개 더`) opens out for it and the day follows it there, the outline
 * of its place gives its height to what is below as it comes and goes and does not jump it (D40), and a reduced motion
 * lights the row without the fade. jsdom has no layout and no frames: heights and animations are asked here.
 */
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, SHOWS_TIMETABLE, untilTrue, type DayLab } from "./support/day-lab.ts";
import { boxOf, centre, hold, keep, LIST_READY, rest, titles, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";

/* each test has a lab of its own: the mock keeps what was put on a day in the browser, and the rows of 언젠가 that are few are used up by it */
let lab: DayLab | undefined;
beforeEach(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.quit();
});

/** The hours at 1440px, the band folded (more than three rows with no time), and the rows of 언젠가 beside the day. */
const READY =
  "document.querySelectorAll('[data-slot=band-rows] [data-slot=reorder-row]').length >= 3 && document.querySelector('[data-slot=time-axis]') !== null && document.querySelectorAll('[data-slot=side-rows] [data-slot=row-grip]').length > 0";

const openHours = async (reduce = false): Promise<Tab> => {
  const tab = await lab!.openWhen("/day", 1440, 900, READY, SHOWS_TIMETABLE);
  if (reduce) {
    /* the setting is on when the app is opened, as a device with it on has it */
    await tab.media({ reduceMotion: true });
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(tab, READY, 90_000);
  }
  await untilTrue(
    tab,
    `document.querySelector("[data-slot=band-more]")?.getAttribute("aria-expanded") === "false"`,
  );
  /* the day opens past the band: the band is where the row is carried to */
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
  return tab;
};

/** The first row of 언젠가 is carried over the band's second row and held there. */
const carryOverBand = async (tab: Tab) => {
  const from = await centre(
    tab,
    `document.querySelector("[data-slot=side-rows] [data-slot=row-grip]")`,
  );
  const over = await centre(
    tab,
    `document.querySelectorAll("[data-slot=band-rows] > [data-slot=reorder-row]")[1]`,
    false,
  );
  await hold(tab, from, over);
  return over;
};

describe("a row of 언젠가 let go on the band", () => {
  test("schedule.list-order.35: a row let go on the folded band opens it out, stands last in it, and the day is scrolled to it and marks it (plan_1)", async () => {
    const tab = await openHours();
    const [carried] = await titles(tab, "side-rows");
    if (carried === undefined) throw new Error("a row of 언젠가");
    const over = await carryOverBand(tab);
    /* before it is let go the outline stands where the row will: under `N개 더`, past the rows it hides */
    const ghost = await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`);
    const more = await boxOf(tab, `document.querySelector("[data-slot=band-more]")`);
    if (ghost === null || more === null) throw new Error("the outline and the fold");
    expect(ghost.top).toBeGreaterThanOrEqual(more.bottom - 1);
    await tab.touch("touchEnd", over.x, over.y);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=band-more]")?.getAttribute("aria-expanded") === "true"`,
    );
    await untilTrue(tab, `document.querySelector("[data-slot=band-rows] [data-arrived]") !== null`);
    await rest(tab);
    expect((await titles(tab, "band-rows")).at(-1)).toBe(carried);
    const arrived = await boxOf(
      tab,
      `document.querySelector("[data-slot=band-rows] [data-arrived]")`,
    );
    const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    if (arrived === null || scroller === null) throw new Error("the row and the day");
    expect(arrived.top).toBeGreaterThanOrEqual(scroller.top);
    expect(arrived.bottom).toBeLessThanOrEqual(scroller.bottom);
    await tab.close();
  }, 120_000);

  test("schedule.list-order.35: the outline of the place comes and goes by growing, and the axis under it is moved a little at each frame, not by its whole height at one (plan_2)", async () => {
    const tab = await openHours();
    await tab.evaluate(
      `(() => { const scroller = document.querySelector("[data-slot=day-scroll]"); const axis = document.querySelector("[data-slot=time-axis]"); window.__axis = []; window.__look = true; const look = () => { window.__axis.push(axis.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop); if (window.__look) requestAnimationFrame(look); }; look(); })()`,
    );
    const over = await carryOverBand(tab);
    expect(await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`)).not.toBeNull();
    /* away over the app bar, where nothing is put: the outline is given back */
    for (let step = 1; step <= 6; step += 1) {
      await tab.touch("touchMove", over.x - step * 40, over.y - ((over.y - 24) * step) / 6);
      await wait(40);
    }
    await untilTrue(tab, `document.querySelector("[data-slot=drop-end]") === null`);
    await tab.touch("touchEnd", over.x - 240, 24);
    const seen = await tab.evaluate<ReadonlyArray<number>>(
      `(() => { window.__look = false; return window.__axis; })()`,
    );
    const first = seen[0] ?? 0;
    const steps = seen.slice(1).map((top, at) => Math.abs(top - (seen[at] ?? top)));
    /* it was moved (the outline is a row high) ... */
    expect(Math.max(...seen) - first).toBeGreaterThan(30);
    /* ... by no more than a part of that at a frame, and it is back where it was */
    expect(Math.max(...steps)).toBeLessThan(30);
    expect(steps.filter((step) => step > 0).length).toBeGreaterThan(3);
    expect(Math.abs((seen.at(-1) ?? first) - first)).toBeLessThan(1);
    await tab.close();
  }, 120_000);

  test("schedule.list-order.36: the row let go is lit with a fade that ends, and with a reduced motion it is lit at once without one (plan_5)", async () => {
    const lit = async (reduce: boolean) => {
      const tab = await openHours(reduce);
      const over = await carryOverBand(tab);
      await tab.touch("touchEnd", over.x, over.y);
      await untilTrue(
        tab,
        `document.querySelector("[data-slot=band-rows] [data-arrived]") !== null`,
      );
      const animations = await tab.evaluate<number>(
        `document.querySelector("[data-slot=band-rows] [data-arrived]").getAnimations().filter((each) => each.effect?.getKeyframes().some((frame) => "backgroundColor" in frame)).length`,
      );
      const face = await tab.evaluate<string>(
        `getComputedStyle(document.querySelector("[data-slot=band-rows] [data-arrived]")).backgroundColor`,
      );
      /* what lit it is let go of in the end, with the fade or without */
      await untilTrue(
        tab,
        `document.querySelector("[data-slot=band-rows] [data-arrived]") === null`,
        10_000,
      );
      const after = await tab.evaluate<string>(
        `getComputedStyle(document.querySelector("[data-slot=band-rows] > [data-slot=reorder-row]:last-child")).backgroundColor`,
      );
      await tab.close();
      return { animations, face, after };
    };
    const fades = await lit(false);
    expect(fades.animations).toBeGreaterThan(0);
    const still = await lit(true);
    expect(still.animations).toBe(0);
    /* lit at once: the face has the colour of the mark, which is not what it is once let go */
    expect(still.face).not.toBe(still.after);
  }, 180_000);
});

/** The day as its list, whatever an earlier tab of this browser chose (the choice is the device's). */
const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;

describe("a to-do in hand on the day's list (the hold of 날짜에 놓기)", () => {
  for (const how of ["click", "Enter"] as const) {
    test(`schedule.list-order.35: with a row of 언젠가 in hand the end of the list is a place to press, and ${how} puts it there, scrolled to and marked (J-5)`, async () => {
      const tab = await lab!.openWhen(
        "/day",
        1440,
        900,
        `${LIST_READY} && document.querySelectorAll('[data-slot=side-rows] [data-slot=side-row]').length > 0`,
        LIST,
      );
      const [carried] = await titles(tab, "side-rows");
      if (carried === undefined) throw new Error("a row of 언젠가");
      const before = await titles(tab, "list-rows");
      const side = `document.querySelector("[data-slot=side-rows] [data-slot=side-row]")`;
      /* in hand: by a press, or by the key on the focused button */
      if (how === "click") {
        const at = await centre(tab, side);
        await tab.click(at.x, at.y);
      } else {
        await tab.evaluate(`${side}.focus()`);
        await tab.key("Enter");
      }
      await untilTrue(tab, `${side}.getAttribute("aria-pressed") === "true"`);
      /* the end of the list is a button, a row high, once it has been given its room */
      await untilTrue(
        tab,
        `document.querySelector("[data-slot=drop-end]")?.tagName === "BUTTON" && document.querySelector("[data-slot=drop-end]").getBoundingClientRect().height >= 48`,
      );
      await keep(tab, `day-list-1440-held-${how}`);
      const end = `document.querySelector("[data-slot=drop-end]")`;
      if (how === "click") {
        const at = await centre(tab, end);
        await tab.click(at.x, at.y);
      } else {
        await tab.evaluate(`${end}.focus()`);
        await tab.key("Enter");
      }
      await untilTrue(
        tab,
        `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length === ${before.length + 1}`,
      );
      await untilTrue(
        tab,
        `document.querySelector("[data-slot=list-rows] [data-arrived]") !== null`,
      );
      await rest(tab);
      expect((await titles(tab, "list-rows")).at(-1)).toBe(carried);
      const arrived = await boxOf(
        tab,
        `document.querySelector("[data-slot=list-rows] [data-arrived]")`,
      );
      const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
      if (arrived === null || scroller === null) throw new Error("the row and the day");
      expect(arrived.top).toBeGreaterThanOrEqual(scroller.top);
      expect(arrived.bottom).toBeLessThanOrEqual(scroller.bottom);
      /* it is no longer in hand, and its place is given back */
      await untilTrue(tab, `document.querySelector("[data-slot=drop-end]") === null`);
      await tab.close();
    }, 120_000);
  }
});

/** A screen so low that the day's list runs past it: the end of the list is below what is seen. */
const LOW = 520;

const openLongList = async (): Promise<Tab> => {
  const tab = await lab!.openWhen(
    "/day",
    1280,
    LOW,
    `${LIST_READY} && document.querySelectorAll('[data-slot=side-rows] [data-slot=side-row]').length > 0`,
    LIST,
  );
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
  await rest(tab);
  const list = await boxOf(tab, `document.querySelector("[data-slot=list-rows]")`);
  const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
  if (list === null || scroller === null) throw new Error("the list and the day");
  /* what the test is about: the end of the list is under the edge of what is seen */
  expect(list.bottom).toBeGreaterThan(scroller.bottom);
  return tab;
};

describe("the end of a day's list longer than the screen", () => {
  test("schedule.list-order.35: a row of 언젠가 carried over it has the outline of its place in sight (QA5 P2-2)", async () => {
    const tab = await openLongList();
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=side-rows] [data-slot=row-grip]")`,
    );
    const over = await centre(
      tab,
      `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")[1]`,
      false,
    );
    await hold(tab, from, over);
    const ghost = await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`);
    const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    if (ghost === null || scroller === null) throw new Error("the outline and the day");
    expect(ghost.top).toBeGreaterThanOrEqual(scroller.top);
    expect(ghost.bottom).toBeLessThanOrEqual(scroller.bottom);
    await keep(tab, "day-list-1280-low-carried");
    await tab.touch("touchEnd", over.x, over.y);
    await tab.close();
  }, 120_000);

  test("schedule.list-order.35: a row of 언젠가 in hand has the place to press in sight, and pressing it puts the row last (QA5 P2-2)", async () => {
    const tab = await openLongList();
    const [carried] = await titles(tab, "side-rows");
    if (carried === undefined) throw new Error("a row of 언젠가");
    const side = await centre(
      tab,
      `document.querySelector("[data-slot=side-rows] [data-slot=side-row]")`,
    );
    await tab.click(side.x, side.y);
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=drop-end]")?.tagName === "BUTTON" && document.querySelector("[data-slot=drop-end]").getBoundingClientRect().height >= 48`,
    );
    await rest(tab);
    const end = await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`);
    const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    if (end === null || scroller === null) throw new Error("the place and the day");
    expect(end.top).toBeGreaterThanOrEqual(scroller.top);
    expect(end.bottom).toBeLessThanOrEqual(scroller.bottom);
    await keep(tab, "day-list-1280-low-held");
    await tab.click((end.left + end.right) / 2, (end.top + end.bottom) / 2);
    await untilTrue(tab, `document.querySelector("[data-slot=list-rows] [data-arrived]") !== null`);
    expect((await titles(tab, "list-rows")).at(-1)).toBe(carried);
    await tab.close();
  }, 120_000);
});
