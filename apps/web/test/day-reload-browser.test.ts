/**
 * The day drawn again by a reload with something of the person's on the way (QA 2026.12.03-9 P2-3, P2-4; D82): the app
 * draws itself again by itself when the server turns its build away, and what was written must be there in the first
 * frame of the new page. A real Chrome over the mock server (`support/day-lab.ts`): the reads the server cannot answer
 * after the write went up are the mock's `error` (reads fail, writes go), and the reads of the new page are late (`slow`).
 * The page is drawn again the way the app does it (`pwa/auto-update.ts`): as the field is left, once nothing is being kept
 * on the device (`whenIdle`), with no wait of the test's own in between (code review 2026.12.04-1 arch-041-02).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vite-plus/test";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { LIST_READY, wait } from "./support/list-order.ts";
import type { Tab } from "./support/browser.ts";
import { holdPagesAt } from "./support/test-clock.ts";

/* a Wednesday afternoon: the day before and after today are in the week strip, at every hour the tests are run */
let release: (() => void) | undefined;
beforeEach(() => {
  release = holdPagesAt("2026-12-02T14:00:00+09:00");
});
afterEach(() => {
  release?.();
});
let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterAll(async () => {
  await lab?.quit();
});

const LIST = `localStorage.setItem("nabom.prefs.v1", JSON.stringify({ state: { dayView: "list" }, version: 1 }));`;
const WRITE = `document.querySelector("[data-slot=day-list] input")`;
const STRIP = `document.querySelector('[role=group][aria-label="이번 주"]')`;
const SCENARIO = "nabom.mock.scenario";
const SENT = "QA9 보낸 일정";
const TYPED = "QA9 적던 줄";

/** Types `text` on the day's writing line as a keyboard does (an input event per text). */
const type = (tab: Tab, text: string): Promise<unknown> =>
  tab.evaluate(
    `(() => { const field = ${WRITE}; field.focus(); document.execCommand("insertText", false, ${JSON.stringify(text)}); })()`,
  );

const lineOf = (tab: Tab): Promise<string> => tab.evaluate<string>(`${WRITE}.value`);

/** The mock server holds a line titled `title`. */
const taken = (title: string): string =>
  `(JSON.parse(localStorage.getItem("nabom.mock.db.v3") ?? "{}").items ?? []).some((item) => item.title === ${JSON.stringify(title)})`;

/**
 * The field is left, as a tap elsewhere leaves it (the machine's window has no focus of its own: `focusout` is said
 * here), and the page is drawn again as the app draws it for a build that waits: once nothing is being kept on the device.
 */
const leaveAndDrawAgain = async (tab: Tab): Promise<void> => {
  /* in the page: the app's own module of what is in flight, as the dev server hands it to the app (a static import is
     the test's process, not the page's); the reload waits for it as `auto-update.ts` does, a turn after the `focusout` */
  await tab.evaluate(
    `(async () => { const { whenIdle } = await import("/src/shared/pwa/in-flight.ts"); window.__goes = true; const field = ${WRITE}; field.blur(); field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); setTimeout(() => void whenIdle().then(() => location.reload()), 0); })()`,
  );
  await drawn(tab);
};

/** The page drawn again (the document that went answered until then) has its day's rows. */
const drawn = async (tab: Tab): Promise<void> => {
  const until = Date.now() + 60_000;
  while (
    !(await tab.evaluate<boolean>(`window.__goes !== true && (${LIST_READY})`).catch(() => false))
  ) {
    if (Date.now() > until) throw new Error("the page was not drawn again in 60 s");
    await wait(50);
  }
};

/** The day `by` days on from the one open, pressed in the week strip: once it is drawn with its writing line. */
const pressDay = async (tab: Tab, by: number): Promise<void> => {
  const name = await tab.evaluate<string>(
    `(() => { const days = [...${STRIP}.querySelectorAll("[data-fade-active] button")]; const day = days[days.findIndex((each) => each.getAttribute("aria-current") === "date") + ${by}]; day.click(); return day.getAttribute("aria-label"); })()`,
  );
  await untilTrue(
    tab,
    `${STRIP}.querySelector("[aria-current=date]")?.getAttribute("aria-label") === ${JSON.stringify(name)} && document.querySelector("[data-slot=day-scroll]")?.getAttribute("aria-busy") === "false" && ${WRITE} !== null`,
  );
  await wait(400);
};

/**
 * Every frame of the new page from its first: whether its rows are drawn, and whether the line that went up is one of
 * them (`__frames`); and in each frame the writing line is drawn in, the words on it (`__lines`).
 */
const WATCH = `window.__frames = []; window.__lines = []; (() => {
  const look = () => {
    const rows = [...document.querySelectorAll("[data-slot=list-rows] > [data-slot=reorder-row]")];
    if (rows.length > 0) window.__frames.push(rows.some((row) => row.textContent.includes(${JSON.stringify(SENT)})));
    const line = ${WRITE};
    if (line !== null) window.__lines.push(line.value);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/** The day open, its reads failing from now on and its writes going (the build turned away, as QA made it). */
const openFailingDay = async (): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  await lab.fresh();
  const tab = await lab.openWhen("/day", 411, 866, LIST_READY, LIST);
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "error")`);
  return tab;
};

/** A plan written on the day's line goes up: the server takes it. */
const sendPlan = async (tab: Tab): Promise<void> => {
  await type(tab, SENT);
  await tab.key("Enter");
  await untilTrue(tab, taken(SENT));
};

/** The page is drawn again with its reads late, every frame of it watched (`WATCH`), until the plan is drawn and rests. */
const drawAgainLate = async (tab: Tab, after: () => Promise<void>): Promise<void> => {
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "slow")`);
  await tab.beforeLoad(WATCH);
  await after();
  await untilTrue(tab, `window.__frames.at(-1) === true`, 20_000);
  await wait(500);
  await tab.evaluate(`localStorage.setItem(${JSON.stringify(SCENARIO)}, "default")`);
};

/**
 * A plan written on the day's line and taken by the server while it answered no read, words left on the line after it,
 * and the page drawn again as the line is left, with its reads late: the tab, every frame of the new page watched.
 */
const drawnAgain = async (): Promise<Tab> => {
  const tab = await openFailingDay();
  await sendPlan(tab);
  await type(tab, TYPED);
  await drawAgainLate(tab, () => leaveAndDrawAgain(tab));
  return tab;
};

describe("app.pwa.22: the words left on a writing line are there when the page is drawn again", () => {
  test("app.pwa.22: the day drawn again as its writing line is left has the words that were on it", async () => {
    const tab = await drawnAgain();
    expect(await lineOf(tab)).toBe(TYPED);
    await tab.close();
  }, 180_000);
});

describe("app.pwa.29: the words left on a writing line are on it from the first frame the line is drawn in", () => {
  test("app.pwa.29: (QA 2026.12.04-2 P3-5) the day drawn again has the words on its writing line in every frame the line is drawn in", async () => {
    const tab = await drawnAgain();
    const lines = await tab.evaluate<ReadonlyArray<string>>("window.__lines");
    expect(lines.length).toBeGreaterThan(10);
    expect(lines.filter((words) => words !== TYPED)).toEqual([]);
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

describe("app.pwa.24: the words on a writing line are the words of that list", () => {
  test("app.pwa.24: another day pressed in the week strip has its own words on its line, and the day before has its own back", async () => {
    if (lab === undefined) throw new Error("the lab did not start");
    await lab.fresh();
    const tab = await lab.openWhen("/day", 411, 866, LIST_READY, LIST);
    expect(await lineOf(tab)).toBe("");
    await pressDay(tab, 1);
    await type(tab, "내일 적던 줄");
    await pressDay(tab, -1);
    expect(await lineOf(tab)).toBe("");
    await type(tab, "오늘 적던 줄");
    await pressDay(tab, 1);
    expect(await lineOf(tab)).toBe("내일 적던 줄");
    await pressDay(tab, -1);
    expect(await lineOf(tab)).toBe("오늘 적던 줄");
    await tab.close();
  }, 180_000);
});
