/**
 * 로그인한 기기 and 접근 키 in a real Chrome over the mock server (`support/day-lab.ts`): what answers a press far down
 * the list stands over the list, off the screen, and is brought into view under the head. jsdom has no layout and no
 * scroll.
 */
import { failureOf } from "@nabom/contract";
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import {
  atRest,
  manyLogins,
  manyTokens,
  openAccess,
  ROWS,
  toTheFoot as scrollToTheFoot,
} from "./support/access-lab.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";

let lab: DayLab;
beforeAll(async () => {
  lab = await openDayLab();
}, 120_000);
beforeEach(async () => {
  await lab.fresh();
}, 60_000);
afterAll(async () => {
  await lab.quit();
});

const LAST = `[...${ROWS}].at(-1)`;
const ERROR = "[data-slot=alert][data-tone=error]";

/** From now on the end of a row is not answered until `window.__answer()`, which refuses it. */
const refuses = (tab: Tab): Promise<unknown> => {
  const body = JSON.stringify(
    failureOf({ code: "STORE_FAILED", message: "the store failed" }, "req_test"),
  );
  return tab.evaluate(
    `(() => { const real = window.fetch; window.fetch = (input, init) => init?.method === "DELETE" ? new Promise((resolve) => { window.__answer = () => resolve(new Response(${JSON.stringify(body)}, { status: 500, headers: { "content-type": "application/json" } })); }) : real(input, init); })()`,
  );
};

const answer = async (tab: Tab): Promise<void> => {
  await untilTrue(tab, "window.__answer !== undefined");
  await tab.evaluate("window.__answer()");
};

/** Presses the button of a row and says `act` to the question. */
const end = async (tab: Tab, row: string, act: string): Promise<void> => {
  await tab.evaluate(`${row}.click()`);
  const yes = `[...document.querySelectorAll("[role=alertdialog] button")].find((each) => each.textContent === ${JSON.stringify(act)})`;
  await untilTrue(tab, `${yes} !== undefined`);
  await tab.evaluate(`${yes}.click()`);
  await untilTrue(tab, `document.querySelector("[role=alertdialog]") === null`);
};

const toTheFoot = async (tab: Tab): Promise<void> => {
  expect(await scrollToTheFoot(tab)).toBeGreaterThan(200);
};

interface Seen {
  readonly top: number;
  readonly bottom: number;
  /** The foot of the app bar. */
  readonly head: number;
  readonly window: number;
  readonly scrolled: number;
}

/** Where the band `selector` is once it has come and the page has come to rest (its room opens, and only then does the page go to it). */
const whereIs = async (tab: Tab, selector: string): Promise<Seen> => {
  await untilTrue(tab, `document.querySelector(${JSON.stringify(selector)}) !== null`);
  await atRest(tab);
  return tab.evaluate<Seen>(
    `(() => { const band = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { top: band.top, bottom: band.bottom, head: document.querySelector("[data-slot=app-bar]").getBoundingClientRect().bottom, window: window.innerHeight, scrolled: window.scrollY }; })()`,
  );
};

/** The band is whole between the app bar and the foot of the window. */
const expectWhole = (seen: Seen): void => {
  expect(seen.top).toBeGreaterThanOrEqual(seen.head - 0.5);
  expect(seen.bottom).toBeLessThanOrEqual(seen.window);
};

for (const reduceMotion of [false, true])
  test(`account.logins-screen.07: a logout that the server refused far down the list brings the reason under the app bar (reduced motion: ${reduceMotion})`, async () => {
    const tab = await openAccess(lab, "/settings/logins", 20, { change: manyLogins });
    await tab.media({ reduceMotion });
    await refuses(tab);
    await toTheFoot(tab);
    await end(tab, LAST, m.logins_logout());
    await answer(tab);
    expectWhole(await whereIs(tab, ERROR));
  }, 120_000);

test("account.logins-screen.07: on a short list, where the reason is seen as it comes, the page does not move", async () => {
  /* a window so short that the page can scroll once the band has come */
  const tab = await openAccess(lab, "/settings/logins", 2, { height: 400 });
  await refuses(tab);
  await end(tab, `${ROWS}[0]`, m.logins_logout());
  await answer(tab);
  const seen = await whereIs(tab, ERROR);
  expect(seen.scrolled).toBe(0);
  expectWhole(seen);
}, 120_000);

test("account.logins-screen.07: asked about another row while the answer is awaited, the page stays where that row is", async () => {
  const tab = await openAccess(lab, "/settings/logins", 20, { change: manyLogins });
  await refuses(tab);
  await toTheFoot(tab);
  await end(tab, LAST, m.logins_logout());
  await tab.evaluate(`[...${ROWS}].at(-2).click()`);
  await untilTrue(tab, `document.querySelector("[role=alertdialog]") !== null`);
  await answer(tab);
  const seen = await whereIs(tab, ERROR);
  expect(seen.bottom).toBeLessThan(seen.head);
}, 120_000);

test("account.logins-screen.07: the question about another row is left after the reason has opened above it, and the row stays where it is", async () => {
  const tab = await openAccess(lab, "/settings/logins", 20, { change: manyLogins });
  await refuses(tab);
  await toTheFoot(tab);
  await end(tab, LAST, m.logins_logout());
  await tab.evaluate(`[...${ROWS}].at(-2).click()`);
  await untilTrue(tab, `document.querySelector("[role=alertdialog]") !== null`);
  await answer(tab);
  await whereIs(tab, ERROR);
  const top = `[...${ROWS}].at(-2).getBoundingClientRect().top`;
  const asked = await tab.evaluate<number>(top);
  await tab.evaluate(
    `[...document.querySelectorAll("[role=alertdialog] button")].find((each) => each.textContent === ${JSON.stringify(m.common_cancel())}).click()`,
  );
  /* the question's entry of the history is stepped back over, and what follows that step has been drawn */
  await untilTrue(
    tab,
    `document.querySelector("[role=alertdialog]") === null && history.state.layers === undefined`,
  );
  await atRest(tab);
  expect(await tab.evaluate<number>(top)).toBeCloseTo(asked, 0);
}, 120_000);

test("account.logins-screen.07: a revoke of a key that the server refused far down the list brings the reason under the app bar", async () => {
  const tab = await openAccess(lab, "/settings/tokens", 18, { change: manyTokens });
  await refuses(tab);
  await toTheFoot(tab);
  await end(tab, LAST, m.tokens_revoke());
  await answer(tab);
  expectWhole(await whereIs(tab, ERROR));
}, 120_000);

test("account.logins-screen.10: the line about the other device's notifications is brought into view too", async () => {
  const tab = await openAccess(lab, "/settings/logins", 20, {
    change: (state) => {
      manyLogins(state);
      state.weather.devices = [{ id: "psb_old", endpoint: "https://push.example.test/old" }];
    },
  });
  await toTheFoot(tab);
  await end(tab, LAST, m.logins_logout());
  expectWhole(await whereIs(tab, "main [data-slot=alert][data-tone=info]"));
}, 120_000);
