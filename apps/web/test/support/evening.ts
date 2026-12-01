/**
 * The day at half past seven in the evening with its question (`오늘 하루 어땠어요?`) up, in a real Chrome
 * (`list-order-browser`, `day-evening-keyboard-browser`), and the soft keyboard of a phone as far as a desktop Chrome
 * can be made to have one.
 */
import type { Tab } from "./browser.ts";
import { untilTrue, type DayLab } from "./day-lab.ts";
import { LIST_READY, wait } from "./list-order.ts";
import { clockShim } from "./test-clock.ts";

const ASKED = `${LIST_READY} && document.querySelector("[data-slot=evening-ask]") !== null`;

/**
 * The day (its list) of today at half past seven in the evening in Seoul, with the question of the evening drawn one of
 * its two ways: `float` over the foot of the day (today has no emotion left yet and the read that says so lands after the
 * day is opened), or `inline` under the date line (the device has that read already when the day is opened). The mock
 * keeps its memory once something is written: a row is put one down, and today's emotion is taken out of it.
 */
export const openEvening = async (
  lab: DayLab,
  width: number,
  height: number,
  way: "float" | "inline",
): Promise<Tab> => {
  const seoul = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const offset = Date.parse(`${seoul}T19:30:00+09:00`) - Date.now();
  /* the day as its list, whatever an earlier tab of this browser chose (the choice is the device's) */
  const list = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
  const tab = await lab.openWhen("/day", width, height, LIST_READY, `${list}${clockShim(offset)}`);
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
  await untilTrue(tab, ASKED, 60_000);
  await wait(400);
  if (way === "inline") {
    /* the device keeps the read it made (a second after it), and the day is opened again with it */
    await wait(2500);
    await tab.goto(await tab.evaluate<string>("location.href"));
    await untilTrue(tab, ASKED, 60_000);
    await wait(400);
  }
  return tab;
};

/**
 * A phone's soft keyboard comes up: the window of the page is `keyboard` px lower at the same width, with the focus in a
 * field. `interactive-widget=resizes-content` (`index.html`) is what Android Chrome, in the browser and installed, does
 * with it: the layout viewport and the visual viewport both get shorter. Chrome then scrolls the field that has the
 * focus into view where it is not (a desktop Chrome in a resized window does not), which is done here with the same
 * alignment (the middle, if it needs to move).
 */
export const raiseKeyboard = async (
  tab: Tab,
  width: number,
  height: number,
  keyboard: number,
): Promise<void> => {
  await tab.viewport(width, height - keyboard);
  await tab.evaluate(
    `(() => { const field = document.activeElement; const scroller = document.querySelector("[data-slot=day-scroll]"); const at = field.getBoundingClientRect(); const box = scroller.getBoundingClientRect(); if (at.top < box.top || at.bottom > box.bottom) field.scrollIntoView({ block: "center" }); })()`,
  );
};
