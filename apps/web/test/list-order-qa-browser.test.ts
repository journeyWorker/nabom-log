/**
 * What the device QA of 2026.12.01-4 and the review of 2026.12.01-5 found in the lists put in order, in a real Chrome over
 * the mock server: a row of a long list carried while the list scrolls under a finger that does not move, in the day
 * (which scrolls inside the page, `day-scroll`) and in the 할 일 tab (where the document scrolls).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";
import { boxOf, centre, keep, LIST_READY, titles, wait, type Box } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** Rows written into a list, after the mock's own: the day has 34 then. */
const ROWS = 28;

/**
 * Writes `ROWS` rows like the list's first open one (`placement`: the test of an item's placement, with `today` the day
 * the app has as today, `todayIn`) into the mock's memory, once (a test after another finds them written), forgets what
 * was read, and opens the page again once the list holds them all. The mock keeps its memory once something is written: the first row of the list is put one down first.
 */
const lengthen = async (
  tab: Tab,
  slot: string,
  placement: string,
  title: string,
): Promise<void> => {
  await tab.evaluate(
    `document.querySelector("[data-slot=${slot}] > [data-slot=reorder-row] [data-move=down]").click()`,
  );
  await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
  await wait(2500);
  await tab.evaluate(
    `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const today = ${JSON.stringify(await todayIn(tab))}; const like = db.items.find((item) => ${placement} && item.outcome === "open"); for (let at = 1; at <= ${ROWS}; at += 1) { const id = like.id.slice(0, -4) + String(9000 + at); if (db.items.some((item) => item.id === id)) continue; db.items.push({ ...like, id, chainRoot: id, title: ${JSON.stringify(title)} + " " + String(at).padStart(2, "0") }); } localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
  );
  await tab.evaluate(
    `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
  );
  await tab.goto(await tab.evaluate<string>("location.href"));
  await untilTrue(
    tab,
    `document.querySelectorAll("[data-slot=${slot}] > [data-slot=reorder-row] [data-slot=row-grip]").length >= ${ROWS}`,
    60_000,
  );
};

/** The day of today at 384×805, its list 34 rows long, at its top. */
const longDay = async (): Promise<Tab> => {
  const tab = await lab!.openWhen("/day", 384, 805, LIST_READY);
  await lengthen(
    tab,
    "list-rows",
    `item.placement.kind === "date" && item.placement.on === today`,
    "긴 하루",
  );
  await untilTrue(tab, LIST_READY);
  await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
  return tab;
};

describe("schedule.list-order.28: a row carried to the edge of a long day", () => {
  test("schedule.list-order.28: at 384px a day of 34 rows follows a finger held still at its foot, and the row is let go where it was seen, its last, in sight; held still at its head, it is let go first, in sight", async () => {
    const tab = await longDay();
    const rows = await titles(tab, "list-rows");
    const first = rows[0];
    if (first === undefined) throw new Error("the day's rows");
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=list-rows] [data-slot=row-grip]")`,
      false,
    );
    const day = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    if (day === null) throw new Error("the day");

    // the finger goes to the foot of the day and stays there, still, until the day has scrolled to its end
    const down = await holdStill(tab, "list-rows", from, day.bottom - 12, () =>
      untilTrue(tab, DAY_AT_FOOT, 15_000),
    );
    await keep(tab, "day-list-384-edge-dropped");
    expect(down.held.index).toBe(rows.length - 1);
    expect(down.placed.index).toBe(down.held.index);
    expect(down.placed.title).toBe(first);
    expect(Math.abs(down.placed.centre - down.held.centre)).toBeLessThan(down.placed.height / 2);
    expect(down.placed.top).toBeGreaterThanOrEqual(day.top);
    expect(down.placed.bottom).toBeLessThanOrEqual(day.bottom);
    const after = await titles(tab, "list-rows");
    expect(after).toHaveLength(rows.length);
    expect(after.at(-1)).toBe(first);

    // and back: a row near the end held at the head of the day, until it has scrolled to its top, is let go first, in sight
    const last = after.at(-2);
    if (last === undefined) throw new Error("a row near the end");
    const back = await centre(
      tab,
      `document.querySelector('[data-slot=list-rows] > [data-name=${JSON.stringify(last)}] [data-slot=row-grip]')`,
    );
    const up = await holdStill(tab, "list-rows", back, day.top + 12, () =>
      untilTrue(tab, `document.querySelector("[data-slot=day-scroll]").scrollTop === 0`, 15_000),
    );
    await keep(tab, "day-list-384-edge-up-dropped");
    expect(up.held.index).toBe(0);
    expect(up.placed.index).toBe(0);
    expect(up.placed.title).toBe(last);
    expect(Math.abs(up.placed.centre - up.held.centre)).toBeLessThan(up.placed.height / 2);
    expect(up.placed.top).toBeGreaterThanOrEqual(day.top);
    expect(up.placed.bottom).toBeLessThanOrEqual(day.bottom);

    // the finger goes to the foot, the day scrolls under it for 2s, then the finger comes back to the middle and stays
    // there still: the row is let go where it was seen, in the middle of what the day shows (QA5 P1-1)
    const top = await centre(
      tab,
      `document.querySelector("[data-slot=list-rows] [data-slot=row-grip]")`,
      false,
    );
    const middle = (day.top + day.bottom) / 2;
    const midway = await holdStill(tab, "list-rows", top, day.bottom - 12, async () => {
      await wait(2000);
      for (let step = 1; step <= 12; step += 1) {
        await tab.touch(
          "touchMove",
          top.x,
          day.bottom - 12 + ((middle - day.bottom + 12) * step) / 12,
        );
        await wait(28);
      }
      await wait(3000);
      return middle;
    });
    await keep(tab, "day-list-384-edge-then-middle-dropped");
    expect(midway.held.index).toBeGreaterThan(0);
    expect(midway.placed.index).toBe(midway.held.index);
    expect(Math.abs(midway.placed.centre - midway.held.centre)).toBeLessThan(
      midway.placed.height / 2,
    );
    expect(Math.abs(midway.placed.centre - middle)).toBeLessThan(midway.placed.height);
    await tab.close();
  }, 180_000);
});

describe("schedule.list-order.30: a row held still while its list scrolls", () => {
  test("schedule.list-order.30: at 384px a row held still while the day is scrolled under it (another finger, a wheel) takes the place it is over, and is let go there; in the 할 일 tab, held still at the foot of the screen while the page scrolls, it is let go where it was seen", async () => {
    const tab = await longDay();
    const from = await centre(
      tab,
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row]:nth-child(3) [data-slot=row-grip]")`,
      false,
    );
    // the finger takes the third row and stays; the day is scrolled 240px under it, by a wheel's steps
    const day = await holdStill(tab, "list-rows", from, from.y + 6, async () => {
      for (let step = 0; step < 4; step += 1) {
        await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop += 60`);
        await wait(120);
      }
    });
    await keep(tab, "day-list-384-scrolled-under-dropped");
    expect(day.held.index).toBeGreaterThan(5);
    expect(day.placed.index).toBe(day.held.index);
    expect(Math.abs(day.placed.centre - day.held.centre)).toBeLessThan(day.placed.height / 2);
    await tab.close();

    const todo = await lab!.openWhen(
      "/someday",
      384,
      805,
      `document.querySelectorAll("[data-slot=someday-rows] [data-slot=row-grip]").length >= 2`,
    );
    await lengthen(todo, "someday-rows", `item.placement.kind === "someday"`, "긴 언젠가");
    await todo.evaluate(`window.scrollTo(0, 0)`);
    const rows = await titles(todo, "someday-rows");
    const grip = await centre(
      todo,
      `document.querySelector("[data-slot=someday-rows] [data-slot=row-grip]")`,
    );
    const height = await todo.evaluate<number>("window.innerHeight");
    const page = await holdStill(todo, "someday-rows", grip, height - 12, () =>
      untilTrue(
        todo,
        `window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2`,
        15_000,
      ),
    );
    await keep(todo, "todo-384-edge-dropped");
    expect(page.held.index).toBeGreaterThan(rows.length / 2);
    expect(page.placed.index).toBe(page.held.index);
    expect(Math.abs(page.placed.centre - page.held.centre)).toBeLessThan(page.placed.height / 2);
    expect(page.placed.top).toBeGreaterThanOrEqual(0);
    expect(page.placed.bottom).toBeLessThanOrEqual(height);
    await todo.close();
  }, 240_000);
});

const DAY_AT_FOOT = `(() => { const day = document.querySelector("[data-slot=day-scroll]"); return day.scrollTop + day.clientHeight >= day.scrollHeight - 2; })()`;

interface Place {
  readonly index: number;
  readonly title: string;
  readonly top: number;
  readonly bottom: number;
  readonly height: number;
  readonly centre: number;
}

/** A row of the list `slot`, the one `which` (a test of the row's element) picks: its place among the rows and where it is seen. */
const placeOf = (tab: Tab, slot: string, which: string): Promise<Place> =>
  tab.evaluate<Place>(
    `(() => { const rows = [...document.querySelectorAll("[data-slot=${slot}] > [data-slot=reorder-row]")]; const index = rows.findIndex((row) => ${which}); const box = rows[index].getBoundingClientRect(); return { index, title: rows[index].dataset.name, top: box.top, bottom: box.bottom, height: box.height, centre: box.top + box.height / 2 }; })()`,
  );

/**
 * A finger takes the handle at `from`, goes to `y` and stays there without moving at all (no touch event) while
 * `meanwhile` happens (the list scrolls under it, or the finger moves on and says where it stopped) and a little longer;
 * then it is lifted. Where the carried row was seen and the room the others made for it just before, and where it stands
 * once let go and settled.
 */
const holdStill = async (
  tab: Tab,
  slot: string,
  from: Box,
  y: number,
  meanwhile: () => Promise<unknown>,
): Promise<{ readonly held: Place; readonly placed: Place }> => {
  await tab.touch("touchStart", from.x, from.y);
  await wait(80);
  for (let step = 1; step <= 18; step += 1) {
    await tab.touch("touchMove", from.x, from.y + ((y - from.y) * step) / 18);
    await wait(28);
  }
  const moved = await meanwhile();
  const end = typeof moved === "number" ? moved : y;
  await wait(800);
  const held = await placeOf(tab, slot, `row.hasAttribute("data-lifted")`);
  await keep(tab, `${slot}-384-held-${String(held.index)}`);
  await tab.touch("touchEnd", from.x, end);
  await wait(900);
  const placed = await placeOf(tab, slot, `row.dataset.name === ${JSON.stringify(held.title)}`);
  return { held, placed };
};
