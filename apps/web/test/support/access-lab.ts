/**
 * 로그인한 기기 and 접근 키 over the mock server in a real Chrome (`day-lab.ts`), with an account made for the test.
 */
import { seedState } from "../../mocks/seed.ts";
import type { MockState } from "../../mocks/types.ts";
import type { Tab } from "./browser.ts";
import type { DayLab } from "./day-lab.ts";
import { holdPagesAt } from "./test-clock.ts";

/** The day the account is seeded on and the pages are at: its keys are in their days or past them whenever the test runs. */
const TODAY = "2026-12-01";

/** The buttons that end a row, in the rows' order. */
export const ROWS = `document.querySelectorAll("main li button")`;

/**
 * Resolves once what is drawn has come to rest: every room that opens (`Fade fit`) is as tall as what it holds, nothing
 * is on its way out, and the scroll, the page's height and the rows have stood for half a second of frames. A row is in
 * the document before its room has opened: a page scrolled then is still as short as the skeleton left it.
 */
export const atRest = (tab: Tab): Promise<unknown> =>
  tab.evaluate(
    `new Promise((done, fail) => { const end = Date.now() + 20_000; let last = ""; let still = 0; const look = () => { const open = document.querySelector("[data-fade-leaving]") === null && [...document.querySelectorAll(".overflow-y-clip > [data-fade-active]")].every((face) => face.parentElement.getBoundingClientRect().height >= face.getBoundingClientRect().height - 0.5); const now = JSON.stringify([window.scrollY, document.documentElement.scrollHeight, ...[...document.querySelectorAll("main li, main h2")].map((each) => Math.round(each.getBoundingClientRect().top))]); still = open && now === last ? still + 1 : 0; last = now; if (still >= 30) return done(true); if (Date.now() > end) return fail(new Error("never at rest: " + open + " " + now)); requestAnimationFrame(look); }; look(); })`,
  );

/** A phone's page of the app holding the seeded account as `change` leaves it, once it has `rows` rows that can be ended and has come to rest. */
export const openAccess = async (
  lab: DayLab,
  path: string,
  rows: number,
  {
    change = () => {},
    width = 390,
    height = 844,
  }: {
    readonly change?: (state: MockState) => void;
    readonly width?: number;
    readonly height?: number;
  } = {},
): Promise<Tab> => {
  const state = seedState(TODAY);
  change(state);
  const release = holdPagesAt(`${TODAY}T12:00:00+09:00`);
  try {
    const tab = await lab.openWhen(
      path,
      width,
      height,
      `${ROWS}.length === ${rows}`,
      `if (sessionStorage.getItem("seeded") === null) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("nabom.mock.db.v3", ${JSON.stringify(JSON.stringify(state))}); }`,
    );
    await atRest(tab);
    return tab;
  } finally {
    release();
  }
};

/** This browser and twenty other logins: a list longer than the phone. */
export const manyLogins = (state: MockState): void => {
  const [here, other] = state.account.logins;
  if (here === undefined || other === undefined) throw new Error("the seed has no logins");
  state.account.logins = [
    here,
    ...Array.from({ length: 20 }, (_, at) => ({
      ...other,
      id: `mockLogin${at}`,
      lastUsedAt: other.lastUsedAt - at,
    })),
  ];
};

/** The seeded keys and fifteen more past their day: they are not counted against the five. */
export const manyTokens = (state: MockState): void => {
  const past = state.account.tokens.at(-1);
  if (past === undefined) throw new Error("the seed has no keys");
  state.account.tokens.push(
    ...Array.from({ length: 15 }, (_, at) => ({
      ...past,
      id: `${past.id.slice(0, -4)}${9000 + at}`,
    })),
  );
};

/** To the end of the page, where the head of the list is off the screen. */
export const toTheFoot = (tab: Tab): Promise<number> =>
  tab.evaluate<number>("window.scrollTo(0, document.documentElement.scrollHeight), window.scrollY");
