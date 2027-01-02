/**
 * The rows of 로그인한 기기 and 접근 키 in a real Chrome over the mock server (`support/access-lab.ts`): neither the
 * connection nor a late read moves a row the person is looking at (D40), and a name in large letters breaks between its
 * words. jsdom has no layout.
 */
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import type { Tab } from "./support/browser.ts";
import { manyLogins, manyTokens, openAccess, toTheFoot } from "./support/access-lab.ts";
import { openDayLab, untilTrue, type DayLab } from "./support/day-lab.ts";
import { wait } from "./support/list-order.ts";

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

/** Where the rows and the heads of their groups stand on the screen. */
const tops = (tab: Tab): Promise<ReadonlyArray<number>> =>
  tab.evaluate(
    `[...document.querySelectorAll("main li, main h2")].map((each) => Math.round(each.getBoundingClientRect().top))`,
  );

/** Waits until the screen says `words` in a band, or no longer does (`there`), and what moves for it has come to rest. */
const said = async (tab: Tab, words: string, there: boolean): Promise<void> => {
  await untilTrue(
    tab,
    `[...document.querySelectorAll("main [data-slot=alert]")].some((each) => each.textContent.includes(${JSON.stringify(words)})) === ${there}`,
  );
  await wait(600);
};

for (const { path, rows, change, words } of [
  { path: "/settings/logins", rows: 20, change: manyLogins, words: m.logins_offline() },
  { path: "/settings/tokens", rows: 18, change: manyTokens, words: m.tokens_offline() },
])
  test(`account.logins-screen.06: a connection that goes and comes while ${path} is looked at moves no row`, async () => {
    const tab = await openAccess(lab, path, rows, { change });
    await wait(600);
    const before = await tops(tab);
    await tab.offline(true);
    await said(tab, words, true);
    expect(await tops(tab)).toEqual(before);
    /* the line is seen at the foot, and the connection comes back while it is */
    await toTheFoot(tab);
    const atTheFoot = await tops(tab);
    await tab.offline(false);
    await said(tab, words, false);
    expect(await tops(tab)).toEqual(atTheFoot);
  }, 120_000);

test("account.logins-screen.06: with no connection the line a key is written on stays and takes nothing", async () => {
  const tab = await openAccess(lab, "/settings/tokens", 3);
  const takes = `document.querySelector("main li input")?.disabled === false`;
  await tab.offline(true);
  await said(tab, m.tokens_offline(), true);
  expect(await tab.evaluate<boolean>(`document.querySelector("main li input") !== null`)).toBe(
    true,
  );
  expect(await tab.evaluate<boolean>(takes)).toBe(false);
  await tab.offline(false);
  await said(tab, m.tokens_offline(), false);
  expect(await tab.evaluate<boolean>(takes)).toBe(true);
}, 120_000);

/** From now on a read of the logins has one more of them, the last used but this one, and waits for `window.__answer()`. */
const ONE_MORE = `(() => {
  const held = [];
  const real = window.fetch;
  window.__answer = () => held.splice(0).forEach((resolve) => resolve());
  window.__asked = () => held.length > 0;
  window.fetch = async (input, init) => {
    const response = await real(input, init);
    if (!String(input).includes("/v1/logins")) return response;
    const body = await response.json();
    body.data.items.splice(1, 0, { ...body.data.items[1], id: "mockLoginNew", device: "windows", browser: "edge" });
    await new Promise((resolve) => held.push(resolve));
    return new Response(JSON.stringify(body), { status: response.status, headers: response.headers });
  };
  /* a minute on: what was read is old, and is read again as the screen is entered */
  const Before = Date;
  globalThis.Date = new Proxy(Before, { get: (target, key, receiver) => key === "now" ? () => Before.now() + 60_000 : Reflect.get(target, key, receiver) });
})()`;

interface Row {
  readonly name: string;
  readonly top: number;
}

const NAMED_TOPS = `[...document.querySelectorAll("main li")].map((each) => ({ name: each.querySelector("p span").textContent, top: Math.round(each.getBoundingClientRect().top) }))`;

test("account.logins-screen.01: a login that a late read brings comes after the rows already there, which stay where they are", async () => {
  const tab = await openAccess(lab, "/settings/logins", 2);
  await tab.evaluate(ONE_MORE);
  await tab.evaluate(`document.querySelector("[data-way-back]").click()`);
  const door = `document.querySelector('a[href="/settings/logins"]')`;
  await untilTrue(tab, `location.pathname === "/settings" && ${door} !== null`);
  await wait(600);
  await tab.evaluate(`${door}.click()`);
  /* what was read before stands while the new read is on its way */
  await untilTrue(tab, `window.__asked() && document.querySelectorAll("main li").length === 3`);
  await wait(600);
  const before = await tab.evaluate<ReadonlyArray<Row>>(NAMED_TOPS);
  await tab.evaluate("window.__answer()");
  await untilTrue(tab, `document.querySelectorAll("main li").length === 4`);
  await wait(600);
  const after = await tab.evaluate<ReadonlyArray<Row>>(NAMED_TOPS);
  expect(after.slice(0, 3)).toEqual(before);
  expect(after[3]?.name).toBe("Windows PC · Edge");
}, 120_000);

/** Every word of every row's name and how many lines it is on; and the rows whose words run past them. */
const NAMES = `(() => {
  const words = [];
  for (const name of document.querySelectorAll("main li p span:first-child")) {
    let from = 0;
    for (const word of name.textContent.split(" ")) {
      const range = document.createRange();
      range.setStart(name.firstChild, from);
      range.setEnd(name.firstChild, from + word.length);
      words.push({ word, lines: range.getClientRects().length, size: getComputedStyle(name).fontSize });
      from += word.length + 1;
    }
  }
  const past = [...document.querySelectorAll("main li")].filter((row) => row.scrollWidth > row.clientWidth).length;
  return { words, past };
})()`;

interface Names {
  readonly words: ReadonlyArray<{
    readonly word: string;
    readonly lines: number;
    readonly size: string;
  }>;
  readonly past: number;
}

/** The names of the rows at 200% text on a phone 360px wide. */
const largeNames = async (tab: Tab): Promise<Names> => {
  await tab.evaluate(`document.documentElement.style.fontSize = "200%", true`);
  await wait(600);
  return tab.evaluate<Names>(NAMES);
};

test("account.logins-screen.01: at 200% text on a 360px phone no word of a device's name is broken", async () => {
  const tab = await openAccess(lab, "/settings/logins", 2, { width: 360 });
  const { words, past } = await largeNames(tab);
  expect(words.map((each) => each.word)).toContain("Chrome");
  expect(words.every((each) => each.size === "32px")).toBe(true);
  expect(words.filter((each) => each.lines !== 1)).toEqual([]);
  expect(past).toBe(0);
}, 120_000);

test("account.logins-screen.01: at 200% text a key's name with no space in it does not run past its row", async () => {
  const tab = await openAccess(lab, "/settings/tokens", 3, {
    width: 360,
    change: (state) => {
      const [first] = state.account.tokens;
      if (first === undefined) throw new Error("the seed has no keys");
      first.name = "abcdefghijklmnopqrst";
    },
  });
  expect((await largeNames(tab)).past).toBe(0);
}, 120_000);
