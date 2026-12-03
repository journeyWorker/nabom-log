/**
 * The day drawn again by a reload with something of the person's on the way (QA 2026.12.03-9 P2-3, P2-4; D82): the app
 * draws itself again by itself when the server turns its build away, and what was written must be there in the first
 * frame of the new page. A real Chrome over the mock server (`support/day-lab.ts`): the reads the server cannot answer
 * after the write went up are the mock's `error` (reads fail, writes go), and the reads of the new page are late (`slow`).
 */
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { LIST_READY, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const SCENARIO = "nabom.mock.scenario";
const SENT = "QA9 보낸 일정";
const TYPED = "QA9 적던 줄";

/** Types `text` on the day's writing line as a keyboard does (an input event per text). */
const type = (tab: Tab, text: string): Promise<unknown> =>
  tab.evaluate(
    `(() => { const field = ${WRITE}; field.focus(); document.execCommand("insertText", false, ${JSON.stringify(text)}); })()`,
  );

/** The field is left, as a tap elsewhere leaves it (the machine's window has no focus of its own: `focusout` is said here). */
const leave = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `(() => { const field = ${WRITE}; field.blur(); field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); })()`,
  );

/** Every frame of the new page from its first: whether its rows are drawn, and whether the line that went up is one of them. */
const WATCH = `window.__frames = []; (() => {
  const look = () => {
    const rows = [...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")];
    if (rows.length > 0) window.__frames.push(rows.some((row) => row.textContent.includes(${JSON.stringify(SENT)})));
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/**
 * A plan written on the day's line and taken by the server while it answered no read, words left on the line after it,
 * and the page drawn again with its reads late: the tab, with every frame of the new page watched (`WATCH`).
 */
const drawnAgain = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  await lab.fresh();
  const tab = await lab.openWhen("/day", 411, 866, LIST_READY, LIST);
  // the server takes writes and answers no read (the build turned away, as QA made it)
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "error")`);
  await type(tab, SENT);
  await tab.key("Enter");
  await untilTrue(
    tab,
    `(JSON.parse(localStorage.getItem("nabom.mock.db.v3") ?? "{}").items ?? []).some((item) => item.title === ${JSON.stringify(SENT)})`,
  );
  // words on the line that were not sent, the field left
  await type(tab, TYPED);
  await leave(tab);
  // what the device keeps is written a moment after (the reads' copy, the drafts)
  await wait(1_500);
  // the page is drawn again; its reads come late
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "slow")`);
  await tab.beforeLoad(WATCH);
  await tab.reload();
  await untilTrue(tab, LIST_READY, 60_000);
  await untilTrue(tab, `window.__frames.at(-1) === true`, 20_000);
  await wait(500);
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "default")`);
  return tab;
};

describe("app.pwa.22: the words left on a writing line are there when the page is drawn again", () => {
  test("app.pwa.22: the day drawn again by a reload has the words that were on its writing line", async () => {
    const tab = await drawnAgain();
    expect(await tab.evaluate<string>(`${WRITE}.value`)).toBe(TYPED);
    await tab.close();
  }, 180_000);
});

describe("app.pwa.23: a write the server took is drawn from the first frame of the page drawn again", () => {
  test("app.pwa.23: a plan the server took while its reads failed is in every frame of the day drawn again, its reads late", async () => {
    const tab = await drawnAgain();
    const frames = await tab.evaluate<ReadonlyArray<boolean>>("window.__frames");
    expect(frames.length).toBeGreaterThan(10);
    expect(frames.filter((has) => !has)).toEqual([]);
    await tab.close();
  }, 180_000);
});
