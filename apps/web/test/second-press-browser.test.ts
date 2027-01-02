/**
 * Two quick presses on one spot, in a real Chrome over the mock server (`support/day-lab.ts`), by a finger (the touch
 * panel's events): the second does not press what the first brought there, and every other press goes through (D149).
 *
 * No step stands on how fast the machine is. A press is sent with the time the page is told it happened
 * (`event.timeStamp`), 120ms after the one before, and is sent once what it is to land on is drawn under the spot.
 */
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate } from "~/shared/lib/dates.ts";
import type { Tab } from "./support/browser.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { clockShim, OFFSET_ENV } from "./support/test-clock.ts";

let lab: DayLab | undefined;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
afterEach(async () => {
  await lab?.closeTabs();
});
afterAll(async () => {
  await lab?.quit();
});

/** The page's day is 2026-12-23: 12/22, the day the look back is opened from, is the one before. */
const NOON = "2026-12-23T12:00:00+09:00";
const PAGE = "[data-scroll-restoration-id=page]";
const DOOR = `document.querySelector('[data-opener="face-spot"]')`;
const STILL = `!document.documentElement.matches(":active-view-transition")`;
const CLOSE = `document.querySelector(${JSON.stringify(`${PAGE} button[aria-label="${m.common_close()}"]`)})`;
const NEXT_WEEK = `document.querySelector(${JSON.stringify(`button[aria-label="${m.day_week_next()}"]`)})`;
/** Between a press and the next, by the page's own clock. */
const GAP = 120;

/** From before the app's own scripts, so before what refuses a press: every press the page is given, and its click. */
const NOTES_PRESSES = `window.__presses = [];
for (const type of ["pointerdown", "click"]) addEventListener(type, (event) => {
  const on = event.target.closest?.("button, a");
  window.__presses.push({ type, at: event.timeStamp, on: on?.getAttribute("aria-label") ?? "" });
}, true);`;

interface Noted {
  readonly type: "pointerdown" | "click";
  readonly at: number;
  readonly on: string;
}

interface Spot {
  readonly x: number;
  readonly y: number;
}

/** The time of the machine's clock, which the browser takes an event's time on (a run's clock moves this process's). */
const machineNow = (): number => Date.now() - Number(process.env[OFFSET_ENV] ?? 0);

const open = async (path: string, ready: string): Promise<Tab> => {
  if (lab === undefined) throw new Error("the lab did not start");
  const clock = clockShim(Date.parse(NOON) - Date.now());
  const tab = await lab.openWhen(path, 384, 778, ready, `${clock}\n${NOTES_PRESSES}`);
  await untilTrue(tab, STILL);
  return tab;
};

const centre = (tab: Tab, element: string): Promise<Spot> =>
  tab.evaluate<Spot>(`(() => {
    const box = ${element}.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);

/** A finger's tap at `spot`, as of `at`. */
const tap = async (tab: Tab, { x, y }: Spot, at: number): Promise<void> => {
  await tab.touch("touchStart", x, y, at);
  await tab.touch("touchEnd", x, y, at + 10);
};

/** What a press at `spot` would land on has this name. */
const under = ({ x, y }: Spot, label: string): string =>
  `document.elementFromPoint(${x}, ${y})?.closest("button")?.getAttribute("aria-label") === ${JSON.stringify(label)}`;

/** Two frames on, with no transition running: what a press was going to change has been drawn. */
const settled = async (tab: Tab): Promise<void> => {
  await tab.evaluate(
    "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))",
  );
  await untilTrue(tab, STILL);
};

const path = (tab: Tab): Promise<string> => tab.evaluate<string>("location.pathname");

/** The look back of 12/22, opened from that day by its door, at its emotion's step (`×` at its head). */
const openMood = async (): Promise<Tab> => {
  const tab = await open("/day/2026-12-22", `${DOOR} !== null`);
  await tab.evaluate(`${DOOR}.click()`);
  const head = `document.querySelector("${PAGE} h1")?.textContent ?? ""`;
  const at = (step: string): string => `(${head}).includes(${JSON.stringify(` · ${step} · `)})`;
  const card = `document.querySelector("[data-slot=day-card] button")`;
  const next = `[...document.querySelectorAll("${PAGE} button")].find((button) => button.textContent.trim() === ${JSON.stringify(m.record_next())})`;
  await untilTrue(
    tab,
    `(${at(m.record_step_name_card())} && ${card} !== null) || (${at(m.record_step_name_today())} && ${next} !== undefined)`,
  );
  await tab.evaluate(`(${card} ?? ${next}).click()`);
  await untilTrue(tab, `${at(m.record_step_name_mood())} && ${CLOSE} !== null`);
  await untilTrue(tab, STILL);
  return tab;
};

/** `×` pressed by a finger, and the day drawn under where it was: `다음 주` is there now. */
const closeByFinger = async (tab: Tab): Promise<{ readonly spot: Spot; readonly at: number }> => {
  const spot = await centre(tab, CLOSE);
  await tab.evaluate("window.__presses.length = 0");
  const at = machineNow();
  await tap(tab, spot, at);
  await untilTrue(tab, under(spot, m.day_week_next()));
  return { spot, at };
};

test("app.review.28: × pressed twice by a finger stops at the day the look back was opened from", async () => {
  const tab = await openMood();
  const { spot, at } = await closeByFinger(tab);
  await tap(tab, spot, at + GAP);
  await untilTrue(tab, `window.__presses.filter((each) => each.type === "click").length === 2`);
  await settled(tab);
  const presses = await tab.evaluate<ReadonlyArray<Noted>>("window.__presses");
  const [first, second] = presses.filter(({ type }) => type === "pointerdown");
  // the page was given what a person does: the second press 120ms after the first, its click on `다음 주`
  expect((second as Noted).at - (first as Noted).at).toBeCloseTo(GAP, 0);
  expect(presses.filter(({ type }) => type === "click").map(({ on }) => on)).toEqual([
    m.common_close(),
    m.day_week_next(),
  ]);
  expect(await path(tab)).toBe("/day/2026-12-22");
}, 120_000);

test("app.review.29: `다음 주` pressed again and again goes on a week at every press", async () => {
  const tab = await open("/day", `${NEXT_WEEK} !== null`);
  // from today: `오늘` comes into the head at the first press and `다음 주` stays where it was
  const spot = await centre(tab, NEXT_WEEK);
  const at = machineNow();
  for (const press of [0, 1, 2]) await tap(tab, spot, at + press * GAP);
  await untilTrue(tab, `location.pathname === "/day/2027-01-13"`);
  await settled(tab);
  // three presses in one task, so none of the moves is drawn before the next press: each counts from the one before
  await tab.evaluate(
    `(() => { const next = ${NEXT_WEEK}; next.click(); next.click(); next.click(); })()`,
  );
  await untilTrue(tab, `location.pathname === "/day/2027-02-03"`);
  await settled(tab);
  // and the day still drawn, pressed before the next week is, is gone back to and shown. The strip turns to a week once the day's page is drawn (D154): until then its days are the week's before
  const drawn = `document.querySelector('[role=group][aria-label="${m.day_week_strip()}"] [data-fade-active] button[aria-current=date]')`;
  await untilTrue(
    tab,
    `${drawn}.getAttribute("aria-label").startsWith(${JSON.stringify(formatFullDate("2027-02-03"))})`,
  );
  await tab.evaluate(`(() => { const day = ${drawn}; ${NEXT_WEEK}.click(); day.click(); })()`);
  await settled(tab);
  expect(await path(tab)).toBe("/day/2027-02-03");
  await untilTrue(tab, `document.querySelector("[data-slot=day-scroll][aria-busy=true]") === null`);
}, 120_000);

test("app.review.30: a circle pressed twice in a row is checked and unchecked", async () => {
  const circles = `[...document.querySelectorAll("button[data-slot=pressable]")]`;
  const openCircle = `${circles}.find((each) => /, 안 ?함$/.test(each.getAttribute("aria-label") ?? ""))`;
  const tab = await open("/day", `${openCircle} !== undefined`);
  await tab.evaluate(`${openCircle}.scrollIntoView({ block: "center" })`);
  await settled(tab);
  const spot = await centre(tab, openCircle);
  const unchecked = await tab.evaluate<string>(`${openCircle}.getAttribute("aria-label")`);
  const checked = unchecked.replace(/안 ?함$/, "함");
  const at = machineNow();
  await tap(tab, spot, at);
  await untilTrue(tab, under(spot, checked));
  await tap(tab, spot, at + GAP);
  await untilTrue(tab, under(spot, unchecked));
}, 120_000);

test("app.review.31: the same emotion pressed twice in a row is given both presses", async () => {
  const tab = await openMood();
  const name = await tab.evaluate<string>(
    `document.querySelector('${PAGE} [data-slot=choice-card][aria-checked=false]').getAttribute("aria-label")`,
  );
  const card = `document.querySelector(${JSON.stringify(`[aria-label="${name}"]`)})`;
  const spot = await centre(tab, card);
  // what reaches the document is what was not refused: a refused click goes no further than the window
  await tab.evaluate(
    `window.__given = 0; document.addEventListener("click", (event) => { if (event.target.closest("button") === ${card}) window.__given += 1; })`,
  );
  const at = machineNow();
  await tap(tab, spot, at);
  await tap(tab, spot, at + GAP);
  await untilTrue(tab, `window.__given === 2`);
  await untilTrue(tab, `${card}.getAttribute("aria-checked") === "true"`);
}, 120_000);

describe("app.review.32: the keyboard's and a screen reader's press on `다음 주` right after × are not refused", () => {
  test("app.review.32: Enter", async () => {
    const tab = await openMood();
    const { spot } = await closeByFinger(tab);
    await tab.evaluate(`document.elementFromPoint(${spot.x}, ${spot.y}).closest("button").focus()`);
    await tab.key("Enter");
    await untilTrue(tab, `location.pathname === "/day/2026-12-29"`);
  }, 120_000);

  /* a screen reader's activation reaches the page as a mouse's press on the middle of what it activates */
  test("app.review.32: a mouse's press", async () => {
    const tab = await openMood();
    const { spot, at } = await closeByFinger(tab);
    await tab.click(spot.x, spot.y, at + GAP);
    await untilTrue(tab, `location.pathname === "/day/2026-12-29"`);
  }, 120_000);
});

test("app.review.33: another spot of the new screen is pressed while the transition runs", async () => {
  const tab = await openMood();
  const monday = `document.querySelector(${JSON.stringify(`[role=group][aria-label="${m.day_week_strip()}"] button[aria-label^="${formatFullDate("2026-12-21")}"]`)})`;
  const spot = await centre(tab, monday);
  // the transition is held where it starts, so the next press comes while it runs
  await tab.evaluate(`(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (asked) => {
      const made = start(asked);
      void made.ready.then(() => document.getAnimations().forEach((each) => each.pause()));
      return made;
    };
  })()`);
  const { at } = await closeByFinger(tab);
  await untilTrue(
    tab,
    `document.documentElement.matches(":active-view-transition") && document.getAnimations().some((each) => each.playState === "paused")`,
  );
  await tap(tab, spot, at + GAP);
  await untilTrue(tab, `location.pathname === "/day/2026-12-21"`);
}, 120_000);

/* the emotion's form is a view the page swaps by itself: its `←` leaves with no entry of the history written */
test("app.review.34: `←` of an emotion's form pressed twice by a finger stays on the emotions", async () => {
  const back = `button[aria-label="${m.common_back()}"]`;
  const tab = await open(
    "/moods",
    `document.querySelector("[data-slot=item][aria-label]") !== null`,
  );
  await tab.evaluate(`document.querySelector("[data-slot=item][aria-label]").click()`);
  const formBack = `document.querySelector(${JSON.stringify(`${PAGE} ${back}`)})`;
  await untilTrue(tab, `${formBack} !== null`);
  await settled(tab);
  const spot = await centre(tab, formBack);
  await tab.evaluate("window.__entry = history.state; window.__presses.length = 0");
  const at = machineNow();
  await tap(tab, spot, at);
  // the list's own `←` is under the finger now, and nothing was written to the history: only the form's `←` went
  await untilTrue(
    tab,
    `${under(spot, m.common_back())} && document.elementFromPoint(${spot.x}, ${spot.y}).closest(${JSON.stringify(PAGE)}) === null`,
  );
  expect(await tab.evaluate<boolean>("history.state === window.__entry")).toBe(true);
  await tap(tab, spot, at + GAP);
  await untilTrue(tab, `window.__presses.filter((each) => each.type === "click").length === 2`);
  await settled(tab);
  expect(await path(tab)).toBe("/moods");
}, 120_000);
