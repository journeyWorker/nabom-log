/**
 * The lists put in order with one handle (D100), in a real Chrome over the mock server: a row carried by its handle with a
 * real finger, the keyboard's 아래로, a red day that has no handle, and from 840px the row of 언젠가 carried out of its list
 * onto the hours (F6). What jsdom cannot say: motion's drag needs layout and frames. Each screen is kept as a picture for
 * the review (`NABOM_CAPTURES`, a folder; none: nothing is kept).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** A real finger's pace: motion reads the drag from real pointer events and real frames, which fake timers cannot give. */
const wait = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

const keep = async (tab: Tab, name: string): Promise<void> => {
  const folder = process.env["NABOM_CAPTURES"];
  if (folder === undefined || folder === "") return;
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.png`), await tab.screenshot());
};

type Box = { readonly x: number; readonly y: number };

/** The page has come to rest: the scroll that places the day (or the hours) moves nothing any more. */
const rest = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `new Promise((done) => { const scroller = document.querySelector('[data-slot=day-scroll]') ?? document.scrollingElement; let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
  );

/** The centre of the element the expression finds; `scroll`: it is first scrolled into the middle of the screen. */
const centre = async (tab: Tab, find: string, scroll = true): Promise<Box> => {
  await rest(tab);
  if (scroll) await tab.evaluate(`${find}.scrollIntoView({ block: "center" })`);
  await rest(tab);
  return tab.evaluate<Box>(
    `(() => { const box = ${find}.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
  );
};

/** A finger takes the point `from`, goes to `to` in small steps, stays, and is lifted. */
const carry = async (tab: Tab, from: Box, to: Box): Promise<void> => {
  await tab.touch("touchStart", from.x, from.y);
  await wait(80);
  for (let step = 1; step <= 30; step += 1) {
    await tab.touch(
      "touchMove",
      from.x + ((to.x - from.x) * step) / 30,
      from.y + ((to.y - from.y) * step) / 30,
    );
    await wait(32);
  }
  await wait(250);
  await tab.touch("touchEnd", to.x, to.y);
  await wait(500);
};

/** The titles of the rows of a list, in the order they stand. */
const titles = (tab: Tab, slot: string): Promise<ReadonlyArray<string>> =>
  tab.evaluate<ReadonlyArray<string>>(
    `[...document.querySelectorAll("[data-slot=${slot}] > [data-slot=reorder-row]")].map((row) => row.dataset.name)`,
  );

/** The day is drawn: its rows, in the day's order (the scroll is shown once the order is read). */
const LIST_READY =
  "document.querySelectorAll('[data-slot=list-rows] [data-slot=row-grip]').length >= 3 && document.querySelector('[data-slot=day-scroll]')?.getAttribute('aria-busy') === 'false'";

describe("D100: the day's list", () => {
  test("schedule.list-order.10: the third row carried by its handle to the top stays first when the app is opened again", async () => {
    const tab = await lab!.openWhen("/day", 412, 900, LIST_READY);
    const before = await titles(tab, "list-rows");
    const third = before[2];
    if (third === undefined) throw new Error("three rows");
    /* the row's name in the day's order: its id (an item) or `<seriesId>/<day>` */
    const dayKeyOfThird = await tab.evaluate<string>(
      `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")[2]?.dataset.key ?? ""`,
    );
    const grip = (at: number, scroll = true) =>
      centre(
        tab,
        `document.querySelectorAll("[data-slot=list-rows] [data-slot=row-grip]")[${at}]`,
        scroll,
      );
    const [from, top] = [await grip(2), await grip(0, false)];
    await carry(tab, from, { x: top.x, y: top.y - 12 });
    await untilTrue(
      tab,
      `(${JSON.stringify(third)}) === document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row]")?.dataset.name`,
    );
    await keep(tab, "day-list-412-carried");
    /* the order went out and the server keeps it, before the app is opened again */
    await untilTrue(
      tab,
      `(JSON.parse(localStorage.getItem("nabom.mock.db.v3") ?? "{}").orders ?? []).some((each) => each.list.startsWith("day:") && each.order[0] === ${JSON.stringify(dayKeyOfThird)})`,
    );
    /* the device keeps the read it made after the write a second later (`persist.ts`), as a person opens the app again */
    await wait(2500);
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(tab, LIST_READY, 60_000);
    expect((await titles(tab, "list-rows"))[0]).toBe(third);
    // the body of a row is not a handle: a slide to the left opens the postponement, the order stays
    await tab.close();
  }, 120_000);

  test("schedule.list-order.11: Tab reaches the first row's 아래로 and Enter moves it one down, the focus staying on it", async () => {
    const tab = await lab!.openWhen("/day", 412, 900, LIST_READY);
    const [first, second] = await titles(tab, "list-rows");
    await tab.evaluate(
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] button")?.focus()`,
    );
    let named = "";
    for (let press = 0; press < 4 && !named.endsWith("아래로"); press += 1) {
      await tab.key("Tab");
      named = await tab.evaluate<string>(
        `document.activeElement?.getAttribute("aria-label") ?? ""`,
      );
    }
    expect(named).toBe(`${first} 아래로`);
    await keep(tab, "day-list-412-keyboard");
    await tab.key("Enter");
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")[1]?.dataset.name === ${JSON.stringify(first)}`,
    );
    expect((await titles(tab, "list-rows"))[0]).toBe(second);
    await tab.close();
  }, 120_000);
});

describe("D100: the days that are coming", () => {
  test("schedule.list-order.12: a red day has no handle and no buttons in the sheet; the events and plans have both", async () => {
    const tab = await lab!.openWhen(
      "/someday",
      412,
      900,
      "document.querySelectorAll('[data-slot=upcoming-rows] [data-slot=reorder-row]').length > 0",
    );
    await keep(tab, "todo-tab-412");
    const shape = await tab.evaluate<{
      red: number;
      redGrips: number;
      others: number;
      grips: number;
    }>(
      `(() => { const rows = [...document.querySelectorAll("[data-slot=upcoming-rows] > [data-slot=reorder-row]")]; const red = rows.filter((row) => row.querySelector("[data-slot=row-grip-space]")); return { red: red.length, redGrips: red.filter((row) => row.querySelector("[data-slot=row-grip], [data-move]")).length, others: rows.length - red.length, grips: rows.filter((row) => row.querySelector("[data-slot=row-grip]")).length }; })()`,
    );
    expect(shape.redGrips).toBe(0);
    expect(shape.grips).toBe(shape.others);
    await tab.close();
  }, 120_000);
});

describe("D100 F6: one handle, the order or the day", () => {
  test("schedule.list-order.13: at 1280px a row of 언젠가 let go on the second row only moves it, carried out it widens nothing that scrolls, and let go on an hour is put at that hour", async () => {
    const tab = await lab!.openSomeday(1280, 800);
    await keep(tab, "todo-tab-1280");
    const before = await titles(tab, "someday-rows");
    const [first, second] = before;
    if (first === undefined || second === undefined) throw new Error("two someday rows");
    const grip = (at: number, scroll = true) =>
      centre(
        tab,
        `document.querySelectorAll("[data-slot=someday-rows] [data-slot=row-grip]")[${at}]`,
        scroll,
      );
    // on the second row: the order, nothing else
    const [one, two] = [await grip(0), await grip(1, false)];
    await carry(tab, one, { x: two.x, y: two.y + 14 });
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]")[1]?.dataset.name === ${JSON.stringify(first)}`,
    );
    expect(await titles(tab, "someday-rows")).toHaveLength(before.length);
    // out of the list and over the hours: the rows are back in place, the hour is outlined, and let go it is put there
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
    const hour = await tab.evaluate<Box>(
      `(() => { const box = document.querySelector("[data-slot=day-scroll]").getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`,
    );
    const from = await grip(0);
    /* what scrolls sideways before the carry: the carry adds nothing to it (no bar comes while a row is out) */
    const wide = `[...document.querySelectorAll("*")].filter((each) => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).overflowX !== "visible").length`;
    const wideBefore = await tab.evaluate<number>(wide);
    await tab.touch("touchStart", from.x, from.y);
    await wait(60);
    for (let step = 1; step <= 20; step += 1) {
      await tab.touch(
        "touchMove",
        from.x + ((hour.x - from.x) * step) / 20,
        from.y + ((hour.y - from.y) * step) / 20,
      );
      await wait(24);
    }
    await wait(300);
    expect(
      await tab.evaluate<boolean>(`document.querySelector("[data-slot=carried-row]") !== null`),
    ).toBe(true);
    expect(await tab.evaluate<number>(wide)).toBe(wideBefore);
    await keep(tab, "todo-tab-1280-carried-out");
    await tab.touch("touchEnd", hour.x, hour.y);
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]").length === ${before.length - 1}`,
    );
    await tab.close();
  }, 120_000);

  test("schedule.list-order.14: a row let go where nothing is goes back and nothing changes", async () => {
    const tab = await lab!.openSomeday(1280, 800);
    const before = await titles(tab, "someday-rows");
    const from = await centre(
      tab,
      `document.querySelectorAll("[data-slot=someday-rows] [data-slot=row-grip]")[0]`,
    );
    // the app bar: no list, no hour, no day
    await carry(tab, from, { x: 300, y: 24 });
    expect(await titles(tab, "someday-rows")).toEqual(before);
    expect(
      await tab.evaluate<boolean>(`document.querySelector("[data-slot=carried-row]") === null`),
    ).toBe(true);
    await tab.close();
  }, 120_000);

  test("schedule.list-order.15: at 384px a row of 언젠가 has its handle, and carried it changes the order", async () => {
    const tab = await lab!.openWhen(
      "/someday",
      384,
      860,
      "document.querySelectorAll('[data-slot=someday-rows] [data-slot=row-grip]').length >= 2",
    );
    const [first] = await titles(tab, "someday-rows");
    const grip = (at: number, scroll = true) =>
      centre(
        tab,
        `document.querySelectorAll("[data-slot=someday-rows] [data-slot=row-grip]")[${at}]`,
        scroll,
      );
    const [one, two] = [await grip(0), await grip(1, false)];
    await carry(tab, one, { x: two.x, y: two.y + 14 });
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=someday-rows] > [data-slot=reorder-row]")[1]?.dataset.name === ${JSON.stringify(first)}`,
    );
    await keep(tab, "todo-tab-384-carried");
    await tab.close();
  }, 120_000);
});
