/** What the tests of the day's one scroll share (`day-scroll-*-browser`): how the day is opened, and where things stand in it. */
import type { Tab } from "./browser.ts";
import { seedState } from "../../mocks/seed.ts";
import { SHOWS_TIMETABLE, untilTrue, type DayLab } from "./day-lab.ts";
import { LIST_READY, rest, wait } from "./list-order.ts";

/** The box of the day that scrolls. */
export const SCROLL = `document.querySelector("[data-slot=day-scroll]")`;

/** The box of the day's own rows, which is hidden until they are read (the head over them is not, in a list that scrolls with it). */
export const ROWS_BOX = `([...(${SCROLL}?.querySelectorAll("[data-arrive]") ?? [])].at(-1) ?? ${SCROLL})`;

/** A script run before the app's own: the browser has said the app can be installed by the time the day is drawn (Android). */
export const INSTALLABLE = `{ const say = setInterval(() => window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })), 5); setTimeout(() => clearInterval(say), 60000); }`;

/** A script run before the app's own: Hangul is drawn in the face of an Android phone (the test machine's own may be one for code). */
export const PHONE_FACE = `document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("--font-sans", '"Noto Sans CJK KR", "Noto Sans KR", sans-serif'));`;

const SHOWS_LIST =
  "if (localStorage.getItem('nabom.prefs.v1') === null) localStorage.setItem('nabom.prefs.v1', JSON.stringify({ state: { dayView: 'list' }, version: 1 }));";

/** The day as its list at `path`, drawn and at rest. */
export const openList = async (
  lab: DayLab,
  width: number,
  height: number,
  before = "",
  path = "/day",
): Promise<Tab> => {
  /* a day with nothing on it has no rows to wait for */
  const ready = path === "/day" ? LIST_READY : `${SCROLL}?.getAttribute("aria-busy") === "false"`;
  const tab = await lab.openWhen(path, width, height, ready, `${SHOWS_LIST}${before}`);
  await rest(tab);
  return tab;
};

export const TIMETABLE_READY = `document.querySelector("[data-fade-active] [data-slot=time-axis]") !== null && ${SCROLL}.getAttribute("aria-busy") === "false"`;

/** The day as its hours at `path`, drawn and at rest. */
export const openTimetable = async (
  lab: DayLab,
  width: number,
  height: number,
  before = "",
  path = "/day",
): Promise<Tab> => {
  const tab = await lab.openWhen(
    path,
    width,
    height,
    TIMETABLE_READY,
    `${SHOWS_TIMETABLE}${before}`,
  );
  await rest(tab);
  return tab;
};

/** The Monday the days of `dayWorld` are around; its own hour is the caller's (`holdPagesAt`). */
export const TODAY = "2026-11-30";
export const TOMORROW = "2026-12-01";

/**
 * A script run before the app's own: the account of the mock server on `TODAY`, with plans at a time today (one going on at
 * 14:20) and tomorrow, `more` rows with no time today, and nothing at a time on the days after.
 */
export const dayWorld = (more = 6): string => {
  const seed = seedState(TODAY);
  const like = seed.items.find((item) => item.title === "방 정리");
  if (like === undefined) throw new Error("the seeded day");
  const put = (title: string, on: string, start?: string, end?: string): void => {
    const id = `${like.id.slice(0, -4)}${String(9000 + seed.items.length)}`;
    seed.items.push({
      ...like,
      id,
      chainRoot: id,
      chainRootOn: on,
      title,
      placement: { kind: "date", on },
      ...(start === undefined || end === undefined ? {} : { when: { kind: "timed", start, end } }),
    });
  };
  put("정기 모임", TODAY, "13:30", "15:00");
  put("은행 상담", TODAY, "15:30", "16:30");
  put("저녁 약속", TODAY, "19:00", "21:00");
  put("아침 회의", TOMORROW, "09:00", "10:00");
  for (let at = 1; at <= more; at += 1) put(`긴 하루 ${String(at).padStart(2, "0")}`, TODAY);
  return `if (localStorage.getItem('nabom.mock.db.v3') === null) localStorage.setItem('nabom.mock.db.v3', ${JSON.stringify(JSON.stringify(seed))});`;
};

/** Where things of the day stand in the window, and how far it is scrolled. */
export interface Seen {
  readonly top: number;
  readonly max: number;
  readonly view: { readonly top: number; readonly bottom: number };
  readonly title: string;
  readonly bar: number;
  /** The top of the week's days, of the date line and of its choice of the view; the edges of the hours and the band. */
  readonly week: number;
  readonly date: number;
  readonly dateEnd: number;
  readonly choice: number;
  readonly band: number | null;
  /** The band folded to its line under the head, and the line over the hours once it has gone by. */
  readonly line: { readonly top: number; readonly bottom: number } | null;
  readonly passed: { readonly top: number; readonly bottom: number } | null;
  readonly axis: number | null;
}

const READ_SEEN = `(() => {
  const scroll = ${SCROLL};
  const box = (find) => { const at = document.querySelector(find)?.getBoundingClientRect(); return at === undefined ? null : { top: at.top, bottom: at.bottom }; };
  const date = box("main h2") ?? box("section h2");
  return {
    top: scroll.scrollTop,
    max: scroll.scrollHeight - scroll.clientHeight,
    view: box("[data-slot=day-scroll]"),
    title: document.querySelector("main h1").textContent,
    bar: box("main [data-slot=app-bar]").bottom,
    week: box('main [role=group][aria-label="이번 주"]').top,
    date: date.top,
    dateEnd: document.querySelector("[role=radiogroup]").getBoundingClientRect().bottom,
    choice: box("[role=radiogroup]").top,
    band: box("[data-fade-active] [data-slot=untimed-band]")?.top ?? null,
    line: box("[data-slot=band-line]"),
    passed: box("[data-slot=passed-line] button"),
    axis: box("[data-fade-active] [data-slot=time-axis]")?.top ?? null,
  };
})()`;

export const seen = (tab: Tab): Promise<Seen> => tab.evaluate<Seen>(READ_SEEN);

/** The day is at rest after a press: what the press moved has come to its place. */
export const settled = async (tab: Tab): Promise<void> => {
  await wait(350);
  await rest(tab);
};

export const scrollTo = async (tab: Tab, top: number): Promise<void> => {
  await tab.evaluate(`${SCROLL}.scrollTop = ${top}`);
  await settled(tab);
};

/** A button of the page is pressed with the mouse, where it stands (it is not scrolled to). */
export const pressAt = async (tab: Tab, find: string): Promise<void> => {
  const at = await tab.evaluate<{ x: number; y: number; top: boolean }>(
    `(() => { const element = ${find}; const box = element.getBoundingClientRect(); const x = box.left + box.width / 2; const y = box.top + box.height / 2; return { x, y, top: element.contains(document.elementFromPoint(x, y)) }; })()`,
  );
  if (!at.top) throw new Error(`nothing of ${find} is there to be pressed`);
  await tab.click(at.x, at.y);
};

export const VIEW = (name: "목록" | "시간표"): string =>
  `[...document.querySelectorAll("[role=radiogroup] [role=radio]")].find((each) => each.textContent === "${name}")`;
/** A day of the week strip, and the tab of the bar. */
export const DAY = (day: string): string =>
  `document.querySelector('[role=group][aria-label="이번 주"] [aria-label^="${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일"]')`;
export const TAB = (name: string): string =>
  `[...document.querySelectorAll("nav a, nav button")].find((each) => each.textContent.trim() === "${name}")`;

/** The day `day` is the one shown, read and at rest. */
export const dayShown = async (tab: Tab, day: string): Promise<void> => {
  await untilTrue(
    tab,
    `document.querySelector("main h2")?.textContent.startsWith("${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일") && ${SCROLL}.getAttribute("aria-busy") === "false"`,
  );
  await settled(tab);
};

/** Where the hour the day opens at stands: its line, 18px under the line that stands over the hours (`LABEL_LEAD`). */
export const hourLine = (tab: Tab, hour: number): Promise<number> =>
  tab.evaluate<number>(
    `document.querySelectorAll("[data-fade-active] [data-slot=time-axis] > button")[${hour - 6}].getBoundingClientRect().top`,
  );
