/**
 * A line written at the end of a long day (a fold, 859×898, QA 2026.12.02-2 P3-6): the person wrote it, so what is around
 * it gives way in the 200ms of the line that follows. The new row stands where the line was and the line slides down; the
 * scroll that keeps the line in sight is smooth too, so the rows above it do not jump a whole row's height at once (a headless Chrome's frames are too far apart to measure a step's height: the steps of the scroll are counted).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, todayIn, untilTrue, type DayLab } from "./support/day-lab.ts";
import { centre, LIST_READY, rest, wait } from "./support/list-order.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const ROWS = 28;
const WRITE = `document.querySelector("[data-slot=day-list] input")`;

describe("a line written at the end of a long day", () => {
  test("schedule.add-line.follow.fold: (QA P3-6) the scroll that keeps the line in sight is smooth (several steps, not one jump of a row), and the line is in sight when it has come", async () => {
    const tab = await lab!.openWhen("/day", 859, 898, LIST_READY, LIST);
    await tab.evaluate(
      `document.querySelector("[data-slot=list-rows] > [data-slot=reorder-row] [data-move=down]").click()`,
    );
    await untilTrue(tab, `localStorage.getItem("nabom.mock.db.v3") !== null`);
    await wait(2500);
    await tab.evaluate(
      `(() => { const db = JSON.parse(localStorage.getItem("nabom.mock.db.v3")); const today = ${JSON.stringify(await todayIn(tab))}; const like = db.items.find((item) => item.placement.kind === "date" && item.placement.on === today && item.outcome === "open"); for (let at = 1; at <= ${ROWS}; at += 1) { const id = like.id.slice(0, -4) + String(9000 + at); if (db.items.some((item) => item.id === id)) continue; db.items.push({ ...like, id, chainRoot: id, title: "긴 하루 " + String(at).padStart(2, "0") }); } localStorage.setItem("nabom.mock.db.v3", JSON.stringify(db)); })()`,
    );
    await tab.evaluate(
      `(async () => { for (const { name } of await indexedDB.databases()) { const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = fail; }); if (db.objectStoreNames.contains("queryCache")) await new Promise((done) => { const tx = db.transaction("queryCache", "readwrite"); tx.objectStore("queryCache").clear(); tx.oncomplete = done; }); db.close(); } })()`,
    );
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(
      tab,
      `document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]").length >= ${ROWS}`,
      60_000,
    );
    await tab.evaluate(`document.querySelector("[data-slot=day-scroll]").scrollTop = 100000`);
    await rest(tab);
    const at = await centre(tab, WRITE, false);
    await tab.click(at.x, at.y);
    await untilTrue(tab, `document.activeElement === ${WRITE}`);
    await tab.type("새로 쓴 줄");
    /* the scroll that keeps the line in sight is watched from the Enter on: a jump is one scroll of the whole row, smooth is two or more */
    await tab.evaluate(
      `(() => { const scroller = document.querySelector("[data-slot=day-scroll]"); window.__tops = []; scroller.addEventListener("scroll", () => window.__tops.push(scroller.scrollTop)); })()`,
    );
    await tab.key("Enter");
    await wait(900);
    const seen = await tab.evaluate<{ tops: ReadonlyArray<number>; inside: boolean }>(
      `(() => { const box = ${WRITE}.getBoundingClientRect(); const room = document.querySelector("[data-slot=day-scroll]").getBoundingClientRect(); return { tops: window.__tops, inside: box.top >= room.top - 0.5 && box.bottom <= room.bottom + 0.5 }; })()`,
    );
    expect(seen.tops.length).toBeGreaterThanOrEqual(2);
    expect(seen.inside).toBe(true);
    await tab.close();
  }, 180_000);
});
