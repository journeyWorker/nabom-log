/**
 * A line written at the end of a long day (a fold, 859×898, QA 2026.12.02-2 P3-6): the person wrote it, so what is around
 * it gives way in the 200ms of the line that follows. The new row stands where the line was and the line slides down; the
 * scroll that keeps the line in sight is smooth too, so the rows above it do not jump a whole row's height at once.
 *
 * Smooth is read from what the page asks of the browser, not from the page's `scroll` events: Chrome draws a smooth scroll
 * on its compositor, frame by frame, whatever the main thread does, but tells the page of it only at the main thread's
 * frames. On a slow runner (CPU 4× slower) the whole scroll of a row falls inside one main-thread frame and the page hears
 * one `scroll` event for a scroll the screen drew in several steps.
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
  test("schedule.list-order.47: (QA P3-6) the scroll that keeps the line in sight is smooth (several steps, not one jump of a row), and the line is in sight when it has come", async () => {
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
    /* from the Enter on, every scroll asked of the browser (into view, to, by, a set scrollTop) is kept with the behavior it
       comes to (`auto` is the box's `scroll-behavior`), and so is every scroll of the box: a scroll before the first request
       is one the page did not ask for (a jump of the browser's own) */
    await tab.evaluate(
      `(() => {
        const scroller = document.querySelector("[data-slot=day-scroll]");
        const watched = { from: scroller.scrollTop, requests: [], scrolls: 0, unasked: 0 };
        window.__watched = watched;
        const ask = (how, behavior) => watched.requests.push(how + " " + (behavior === undefined || behavior === "auto" ? getComputedStyle(scroller).scrollBehavior : behavior));
        const options = (args) => (typeof args[0] === "object" && args[0] !== null ? args[0].behavior : undefined);
        for (const target of [Element.prototype, window]) for (const name of ["scrollTo", "scroll", "scrollBy"]) {
          const own = target[name];
          target[name] = function (...args) { ask(name, options(args)); return own.apply(this, args); };
        }
        const into = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (...args) { ask("scrollIntoView", options(args)); return into.apply(this, args); };
        for (const name of ["scrollTop", "scrollLeft"]) {
          const own = Object.getOwnPropertyDescriptor(Element.prototype, name);
          Object.defineProperty(Element.prototype, name, { ...own, set(value) { ask(name, undefined); own.set.call(this, value); } });
        }
        scroller.addEventListener("scroll", () => { watched.scrolls += 1; if (watched.requests.length === 0) watched.unasked += 1; });
      })()`,
    );
    await tab.key("Enter");
    await wait(900);
    const seen = await tab.evaluate<{
      moved: number;
      requests: ReadonlyArray<string>;
      scrolls: number;
      unasked: number;
      inside: boolean;
    }>(
      `(() => { const scroller = document.querySelector("[data-slot=day-scroll]"); const box = ${WRITE}.getBoundingClientRect(); const room = scroller.getBoundingClientRect(); const { from, requests, scrolls, unasked } = window.__watched; return { moved: scroller.scrollTop - from, requests, scrolls, unasked, inside: box.top >= room.top - 0.5 && box.bottom <= room.bottom + 0.5 }; })()`,
    );
    /* the box scrolled down to the line, every scroll that took it there was asked smooth, and none came unasked */
    expect(seen.moved).toBeGreaterThan(0);
    expect(seen.scrolls).toBeGreaterThan(0);
    expect(seen.requests).not.toHaveLength(0);
    expect(seen.requests.filter((request) => !request.endsWith(" smooth"))).toEqual([]);
    expect(seen.unasked).toBe(0);
    expect(seen.inside).toBe(true);
    await tab.close();
  }, 180_000);
});
