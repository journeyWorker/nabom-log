/**
 * The lists put in order with one handle (D100), in a real Chrome over the mock server: a row carried by its handle with a
 * real finger, the keyboard's 아래로, a red day that has no handle, and from 840px the row of 언젠가 carried out of its list
 * onto the hours (F6). What jsdom cannot say: motion's drag needs layout and frames. Each screen is kept as a picture for
 * the review (`NABOM_CAPTURES`, a folder; none: nothing is kept).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, SHOWS_TIMETABLE, untilTrue, type DayLab } from "./support/day-lab.ts";
import {
  boxOf,
  carry,
  centre,
  hold,
  keep,
  LIST_READY,
  rest,
  titles,
  wait,
  type Box,
} from "./support/list-order.ts";
import { clockShim } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
/* each test starts from the seeded day: an order, a scroll, a view or an evening one test leaves is not the next one's */
beforeEach(async () => {
  await lab?.fresh();
});
afterAll(async () => {
  await lab?.quit();
});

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

describe("schedule.list-order.22: at 1440px a row of 언젠가 over the day's list outlines its place at the end, over a day of the month outlines that day, and the carried card covers neither", () => {
  test("schedule.list-order.22: at 1440px a row of 언젠가 over the day's list outlines its place at the end, over a day of the month outlines that day, and the carried card covers neither", async () => {
    const tab = await lab!.openWhen(
      "/day",
      1440,
      900,
      `${LIST_READY} && document.querySelectorAll('[data-slot=side-rows] [data-slot=row-grip]').length > 0`,
    );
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
    expect(await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`)).not.toBeNull();
    const card = await boxOf(tab, `document.querySelector("[data-slot=carried-row]")`);
    if (card === null) throw new Error("the carried card");
    expect(card.bottom).toBeLessThan(over.y);
    await keep(tab, "day-list-1440-carried-over");
    await tab.touch("touchEnd", 300, 24);
    await tab.close();

    // the 할 일 tab: over a day of the small month, that day is outlined and the card stands over its upper edge
    const todo = await lab!.openSomeday(1280, 800);
    const grip = await centre(
      todo,
      `document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]")`,
    );
    const day = await todo.evaluate<string>(
      `[...document.querySelectorAll("[data-place-day]")].map((cell) => cell.dataset.placeDay).sort()[3]`,
    );
    const cell = await centre(todo, `document.querySelector('[data-place-day="${day}"]')`, false);
    await hold(todo, grip, cell);
    expect(
      await todo.evaluate<string | null>(
        `document.querySelector("[data-drop-over]")?.dataset.placeDay ?? null`,
      ),
    ).toBe(day);
    const tile = await boxOf(todo, `document.querySelector('[data-place-day="${day}"]')`);
    const pill = await boxOf(todo, `document.querySelector("[data-slot=carried-row]")`);
    if (tile === null || pill === null) throw new Error("the day and the card");
    expect(pill.bottom).toBeLessThanOrEqual(tile.top);
    await keep(todo, "todo-tab-1280-over-day");
    await todo.touch("touchEnd", 300, 24);
    await todo.close();
  }, 180_000);
});

describe("schedule.list-order.23: at 1440px a row of 언젠가 let go on the day's list is its last, scrolled to and marked, and the toast is not over it", () => {
  test("schedule.list-order.23: at 1440px a row of 언젠가 let go on the day's list is its last, scrolled to and marked, and the toast is not over it", async () => {
    const tab = await lab!.openWhen(
      "/day",
      1440,
      900,
      `${LIST_READY} && document.querySelectorAll('[data-slot=side-rows] [data-slot=row-grip]').length > 0`,
    );
    const before = await titles(tab, "list-rows");
    const [carried] = await titles(tab, "side-rows");
    if (carried === undefined) throw new Error("a row of 언젠가");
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
    await tab.touch("touchEnd", over.x, over.y);
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length === ${before.length + 1}`,
    );
    await untilTrue(tab, `document.querySelector("[data-slot=list-rows] [data-arrived]") !== null`);
    await rest(tab);
    await keep(tab, "day-list-1440-dropped");
    const arrived = await boxOf(
      tab,
      `document.querySelector("[data-slot=list-rows] [data-arrived]")`,
    );
    const scroller = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    const toast = await boxOf(tab, `document.querySelector("[data-toast-region] li")`);
    if (arrived === null || scroller === null) throw new Error("the row and the day");
    expect((await titles(tab, "list-rows")).at(-1)).toBe(carried);
    expect(arrived.top).toBeGreaterThanOrEqual(scroller.top);
    expect(arrived.bottom).toBeLessThanOrEqual(scroller.bottom);
    if (toast !== null)
      expect(
        toast.top >= arrived.bottom || toast.bottom <= arrived.top || toast.left >= arrived.right,
      ).toBe(true);
    expect(await boxOf(tab, `document.querySelector("[data-slot=drop-end]")`)).toBeNull();
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.24: a row of 언젠가 taken by its handle with the mouse selects no text of the page, carried over the day or let go", () => {
  test("schedule.list-order.24: a row of 언젠가 taken by its handle with the mouse selects no text of the page, carried over the day or let go", async () => {
    const tab = await lab!.openWhen(
      "/day",
      1440,
      900,
      `${LIST_READY} && document.querySelectorAll('[data-slot=side-rows] [data-slot=row-grip]').length > 0`,
    );
    /* a row of 언젠가 carried over the day by the mouse, as on a computer, and let go over the app bar (nothing is put) */
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=side-rows] [data-slot=row-grip]")`,
    );
    await tab.mouse("mousePressed", from.x, from.y);
    for (let step = 1; step <= 24; step += 1) {
      await tab.mouse("mouseMoved", from.x - step * 25, from.y - step * 8);
      await wait(24);
    }
    const during = await tab.evaluate<string>(`getSelection()?.toString() ?? ""`);
    await keep(tab, "day-list-1440-mouse-carry");
    await tab.mouse("mouseMoved", 300, 24);
    await tab.mouse("mouseReleased", 300, 24);
    await wait(400);
    expect(during).toBe("");
    expect(await tab.evaluate<string>(`getSelection()?.toString() ?? ""`)).toBe("");
    expect(await tab.evaluate<string>(`document.documentElement.style.userSelect`)).toBe("");
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.25: the folded line over the hours names the open plans in the day's order", () => {
  test("schedule.list-order.25: the folded line over the hours names the open plans in the day's order", async () => {
    const tab = await lab!.openWhen(
      "/day",
      390,
      844,
      "document.querySelectorAll('[data-slot=band-rows] [data-slot=reorder-row]').length >= 2 && document.querySelector('[data-slot=time-axis]') !== null",
      SHOWS_TIMETABLE,
    );
    /* the plans the line names are the open ones: two of them, past the band's fold, are put the other way round */
    const said = (): Promise<string> =>
      tab.evaluate<string>(`document.querySelector("[data-slot=passed-line]")?.textContent ?? ""`);
    /* the hours scrolled under the band until the line folds over them (asked again at each frame: the day may still be settling) */
    const fold = async (): Promise<void> => {
      await untilTrue(
        tab,
        `((document.querySelector("[data-slot=day-scroll]").scrollTop = 4000), document.querySelector("[data-slot=passed-line]") !== null)`,
      );
    };
    await tab.evaluate(
      `document.querySelector("[data-slot=day-scroll]").scrollTop = 0; document.querySelector("[data-slot=band-more][aria-expanded=false]")?.click()`,
    );
    await untilTrue(
      tab,
      `document.querySelector("[data-slot=band-more]")?.getAttribute("aria-expanded") !== "false"`,
    );
    await fold();
    const before = await said();
    const open = (await titles(tab, "band-rows")).filter(
      (title): title is string => title !== undefined && before.includes(title),
    );
    const [a, b] = open;
    if (a === undefined || b === undefined) throw new Error(`two open plans in ${before}`);
    expect(before.indexOf(a)).toBeLessThan(before.indexOf(b));
    // `b` 위로 until it stands over `a`
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
    for (let press = 0; press < 8; press += 1) {
      const order = await titles(tab, "band-rows");
      if (order.indexOf(b) < order.indexOf(a)) break;
      await tab.evaluate(
        `document.querySelector('[data-slot=band-rows] [aria-label=${JSON.stringify(`${b} 위로`)}]').click()`,
      );
      await wait(300);
    }
    const order = await titles(tab, "band-rows");
    expect(order.indexOf(b)).toBeLessThan(order.indexOf(a));
    await fold();
    await keep(tab, "day-hours-390-folded");
    const after = await said();
    expect(after.indexOf(b)).toBeLessThan(after.indexOf(a));
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.26: at 390px with the evening question floating, the day's last row and its writing line are scrolled clear of it", () => {
  test("schedule.list-order.26: at 390px with the evening question floating, the day's last row and its writing line are scrolled clear of it", async () => {
    /* half past seven in the evening in Seoul, today */
    const seoul = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    const offset = Date.parse(`${seoul}T19:30:00+09:00`) - Date.now();
    /* the day as its list, whatever an earlier tab of this browser chose (the choice is the device's) */
    const list = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
    const tab = await lab!.openWhen("/day", 390, 844, LIST_READY, `${list}${clockShim(offset)}`);
    /* today has no emotion left yet: the read that says so lands after the day is opened, so the question floats. The
       mock keeps its memory once something is written: a row is put one down, and today's emotion taken out of it */
    await tab.evaluate(
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] [data-move=down]").click()`,
    );
    await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
    /* the write and the reads after it are done (the mock keeps its memory at each): nothing writes it again over the change */
    await wait(2500);
    await tab.evaluate(
      `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); db.record.days = db.record.days.filter((day) => day.day !== ${JSON.stringify(seoul)}); localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
    );
    /* and the device forgets the reads it kept, so the day is opened before its emotion is read */
    await tab.evaluate(
      `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
    );
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(
      tab,
      `${LIST_READY} && document.querySelector("[data-slot=evening-ask]") !== null`,
      60_000,
    );
    await wait(400);
    const floats = await tab.evaluate<boolean>(
      `getComputedStyle(document.querySelector("[data-slot=evening-ask]").parentElement).position === "absolute"`,
    );
    expect(floats).toBe(true);
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
    await rest(tab);
    await keep(tab, "day-list-390-evening-end");
    const card = await boxOf(tab, `document.querySelector("[data-slot=evening-ask]")`);
    const write = await boxOf(
      tab,
      `document.querySelector("[data-slot=day-list] input")?.closest("label")`,
    );
    if (card === null || write === null) throw new Error("the question and the writing line");
    expect(write.bottom).toBeLessThanOrEqual(card.top);
    await tab.close();
  }, 120_000);
});

describe("schedule.list-order.27: the small month of the place column has no month's name alone at its foot", () => {
  test("schedule.list-order.27: the small month of the place column has no month's name alone at its foot", async () => {
    const tab = await lab!.openSomeday(1280, 800);
    await rest(tab);
    await keep(tab, "todo-tab-1280-month");
    const alone = await tab.evaluate<ReadonlyArray<number>>(
      `(() => { const scroller = document.querySelector("[data-slot=place-month] .overflow-y-auto"); const box = scroller.getBoundingClientRect(); return [...scroller.querySelectorAll("p[aria-hidden]")].filter((name) => !name.classList.contains("invisible")).map((name) => name.getBoundingClientRect()).filter((name) => name.top < box.bottom && name.bottom > box.top).map((name) => box.bottom - name.bottom); })()`,
    );
    for (const under of alone) expect(under).toBeGreaterThanOrEqual(36);
    await tab.close();
  }, 120_000);
});
