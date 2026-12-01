/**
 * What the device QA of 2026.12.01-4 found in the lists put in order, in a real Chrome over the mock server: a row of a
 * long day carried to the edge of the day, which scrolls inside the page (`day-scroll`), not the document.
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { boxOf, centre, keep, LIST_READY, titles, wait } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

/** Rows today, at least: the six of the mock and as many written after them as it takes. */
const ROWS = 28;

describe("schedule.list-order.28: a row carried to the edge of a long day", () => {
  test("schedule.list-order.28: at 384px a day of 28 rows follows the finger held at its foot, and the row let go there is its last, in sight; held at its head, the row let go is among its first", async () => {
    const tab = await lab!.openWhen("/day", 384, 805, LIST_READY);
    /* the mock keeps its memory once something is written: a row is put one down and back, then rows are written into it */
    await tab.evaluate(
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] [data-move=down]").click()`,
    );
    await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
    await wait(2500);
    await tab.evaluate(
      `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()); const like = db.items.find((item) => item.placement.kind === "date" && item.placement.on === today && item.outcome === "open"); for (let at = 1; at <= ${ROWS}; at += 1) { const id = like.id.slice(0, -4) + String(9000 + at); db.items.push({ ...like, id, chainRoot: id, title: "긴 하루 " + String(at).padStart(2, "0") }); } localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
    );
    await tab.evaluate(
      `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
    );
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(
      tab,
      `${LIST_READY} && document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length >= ${ROWS}`,
      60_000,
    );
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 0`);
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
    // the finger goes to the foot of the day and stays there, trembling, until the day has scrolled to its end
    const foot = day.bottom - 12;
    await tab.touch("touchStart", from.x, from.y);
    await wait(80);
    for (let step = 1; step <= 18; step += 1) {
      await tab.touch("touchMove", from.x, from.y + ((foot - from.y) * step) / 18);
      await wait(28);
    }
    for (let shake = 0; shake < 100; shake += 1) {
      await tab.touch("touchMove", from.x, foot + (shake % 2 === 0 ? 3 : -3));
      await wait(30);
    }
    const scrolled = await tab.evaluate<boolean>(
      `(() => { const day = document.querySelector("[data-slot=day-scroll]"); return day.scrollTop + day.clientHeight >= day.scrollHeight - 2; })()`,
    );
    await keep(tab, "day-list-384-edge-held");
    await tab.touch("touchEnd", from.x, foot);
    await wait(900);
    await keep(tab, "day-list-384-edge-dropped");
    expect(scrolled).toBe(true);
    const after = await titles(tab, "list-rows");
    expect(after).toHaveLength(rows.length);
    // let go at the end of the day: it is one of its last rows, and it is where the finger was, in sight
    expect(after.indexOf(first)).toBeGreaterThanOrEqual(rows.length - 3);
    const row = await boxOf(
      tab,
      `document.querySelector('[data-slot=list-rows] > [data-name=${JSON.stringify(first)}]')`,
    );
    const seen = await boxOf(tab, `document.querySelector("[data-slot=day-scroll]")`);
    if (row === null || seen === null) throw new Error("the row and the day");
    expect(row.top).toBeGreaterThanOrEqual(seen.top);
    expect(row.bottom).toBeLessThanOrEqual(seen.bottom);

    // and back: the last row held at the head of the day, until it has scrolled to its top, is let go among its first
    const last = after.at(-1);
    if (last === undefined) throw new Error("the last row");
    const back = await centre(
      tab,
      `document.querySelector('[data-slot=list-rows] > [data-name=${JSON.stringify(last)}] [data-slot=row-grip]')`,
    );
    const head = seen.top + 12;
    await tab.touch("touchStart", back.x, back.y);
    await wait(80);
    for (let step = 1; step <= 18; step += 1) {
      await tab.touch("touchMove", back.x, back.y + ((head - back.y) * step) / 18);
      await wait(28);
    }
    for (let shake = 0; shake < 100; shake += 1) {
      await tab.touch("touchMove", back.x, head + (shake % 2 === 0 ? 3 : -3));
      await wait(30);
    }
    const top = await tab.evaluate<number>(
      `document.querySelector("[data-slot=day-scroll]").scrollTop`,
    );
    await tab.touch("touchEnd", back.x, head);
    await wait(900);
    await keep(tab, "day-list-384-edge-up-dropped");
    expect(top).toBe(0);
    expect((await titles(tab, "list-rows")).indexOf(last)).toBeLessThanOrEqual(2);
    await tab.close();
  }, 180_000);
});
