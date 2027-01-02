/**
 * The app's day screen in a real browser, as a person has it: the app's own dev server with its mock server of the
 * account (`VITE_MOCK=1`, the seeded day), and a Chrome of its own (`browser.ts`) at the size of a phone. jsdom has no
 * layout, so what a box cuts or where a scroll rests is asked here.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { launchBrowser, type Browser, type Tab } from "./browser.ts";

const web = new URL("../../", import.meta.url);
/** How much of the last of what the dev server said is kept for the error of one that did not come up. */
const SAID_CHARS = 8000;

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });

export interface DayLab {
  /** The day screen of today as its hours (`시간표`) at `width` by `height`, once its band and axis are drawn and the scroll has come to rest. */
  readonly open: (width?: number, height?: number) => Promise<Tab>;
  /** The calendar tab (this month) at `width` by `height`, once its six rows are drawn. */
  /** Any page of the app at `width` by `height`, once the calendar in it has drawn and come to rest. */
  readonly openPage: (path: string, width: number, height: number) => Promise<Tab>;
  readonly openCalendar: (width: number, height: number, month?: string) => Promise<Tab>;
  /** Any address of the app at `width` by `height`, once `ready` (a JavaScript expression of the page) is true. */
  readonly openWhen: (
    path: string,
    width: number,
    height: number,
    ready: string,
    /** A script that runs in the page before the app's own (a clock, `clockShim`). */
    before?: string,
  ) => Promise<Tab>;
  /** The 할 일 tab at `width` by `height` (600px or more: the place column is beside the list), once the list's handles and the hours are drawn. */
  readonly openSomeday: (width: number, height: number) => Promise<Tab>;
  /** Closes the app's pages without changing the profile (the Back extension works only in that profile). */
  readonly closeTabs: () => Promise<void>;
  /**
   * Closes the tabs it opened and forgets what the browser kept for the app (the mock's memory, the reads kept, the
   * device's choices): the next tab opens the app as the first one did. For tests that each start from the seeded day.
   */
  readonly fresh: () => Promise<void>;
  readonly quit: () => Promise<void>;
}

/**
 * A script that runs before the app's own: a device that has not chosen how the day is shown has chosen its hours
 * (`시간표`, D100), the view the tests of the axis are about. A choice made in the page stands across its reloads.
 */
export const SHOWS_TIMETABLE =
  "if (localStorage.getItem('nabom.prefs.v1') === null) localStorage.setItem('nabom.prefs.v1', JSON.stringify({ state: { dayView: 'timetable' }, version: 1 }));";

/** Resolves when `condition` (a JavaScript expression of the page) is true: it is asked again at each frame. */
export const untilTrue = (tab: Tab, condition: string, within = 20_000): Promise<boolean> =>
  tab.evaluate<boolean>(
    `new Promise((resolve, reject) => { const end = Date.now() + ${within}; const ask = () => { try { if (${condition}) return resolve(true); } catch (error) {} if (Date.now() > end) return reject(new Error(${JSON.stringify(`never true: ${condition}`)})); requestAnimationFrame(ask); }; ask(); })`,
  );

/**
 * Today as the app in `tab` has it, for what a test writes on today: the app's own `todayOf` (the profile's zone, and
 * the person's day that begins at six, D65: from midnight to six it is yesterday) at the page's clock, which a run's clock
 * (`NABOM_TEST_NOW`) and `holdPagesAt` move. Not the calendar date of the machine or of Seoul, which is the next day from
 * midnight to six.
 */
export const todayIn = async (tab: Tab): Promise<LocalDate> =>
  todayOf(new Date(await tab.evaluate<number>("Date.now()")));

export const openDayLab = async (): Promise<DayLab> => {
  const port = await freePort();
  const vp = fileURLToPath(new URL("../../node_modules/.bin/vp", web));
  const server = spawn(vp, ["dev", "--port", String(port), "--host", "127.0.0.1"], {
    cwd: fileURLToPath(web),
    env: { ...process.env, VITE_MOCK: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  /* read as long as it runs: a server whose pipe is full stops */
  let said = "";
  const hear = (chunk: Buffer): void => {
    said = (said + chunk.toString()).slice(-SAID_CHARS);
  };
  server.stdout.on("data", hear);
  server.stderr.on("data", hear);
  const origin = `http://127.0.0.1:${port}`;
  const start = async (): Promise<Browser> => {
    const until = Date.now() + 60_000;
    for (;;) {
      // one that takes the connection and never answers is not up either
      const up = await fetch(origin, {
        signal: AbortSignal.timeout(Math.max(1, until - Date.now())),
      }).then(
        (answer) => answer.ok,
        () => false,
      );
      if (up) return launchBrowser();
      if (Date.now() >= until)
        throw new Error(`the dev server did not come up in 60 s; it said:\n${said}`);
      const { promise: rest, resolve } = Promise.withResolvers<void>();
      setTimeout(resolve, 250);
      await rest;
    }
  };
  // a start that fails at any step leaves no server behind
  const browser = await start().catch((error: unknown) => {
    server.kill();
    throw error;
  });
  /* the lab's tabs that are open: the app's pages */
  const open = new Set<Tab>();
  /*
   * The app's mock server is msw's service worker, and it unregisters itself as the last page it serves goes, at each
   * reload too: a page is then served by a worker whose registration is going, and when that page closes the
   * registration is cleared a moment later. A page of the app opened in that moment (a test after the one that closed
   * its tab) waits in msw's registering for ever and its first screen is never drawn (schedule.list-order.46: `#root`
   * empty, no worker, "Failed to update a ServiceWorker … Not found"). The app's last page lets go of the service workers
   * of the app before it closes, so the page opened next registers its mock server anew.
   */
  const newTab = async (): Promise<Tab> => {
    const tab = await browser.newTab();
    const kept: Tab = {
      ...tab,
      close: async () => {
        open.delete(kept);
        if (open.size === 0) await tab.forgetServiceWorkers(origin);
        await tab.close();
      },
    };
    open.add(kept);
    return kept;
  };
  // a tab that is gone already (its page crashed) must not keep the rest open or stop `fresh` from renewing the browser
  const closeTabs = async (): Promise<void> => {
    for (const tab of open) await tab.close().catch(() => undefined);
  };
  return {
    open: async (width = 390, height = 844) => {
      const tab = await newTab();
      await tab.viewport(width, height);
      await tab.beforeLoad(SHOWS_TIMETABLE);
      await tab.goto(`${origin}/day`);
      // the day is drawn (its rows and its axis are there), and the scroll that places the day has come to rest
      await untilTrue(
        tab,
        "document.querySelectorAll('[data-slot=band-rows] > *').length >= 3 && document.querySelector('[data-slot=time-axis]') !== null",
        90_000,
      );
      await tab.evaluate(
        `new Promise((done) => { const scroller = document.querySelector('[data-slot=day-scroll]'); let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
      );
      return tab;
    },
    openPage: async (path, width, height) => {
      const tab = await newTab();
      await tab.viewport(width, height);
      await tab.goto(`${origin}${path}`);
      await untilTrue(
        tab,
        "[...document.querySelectorAll(\"[class*='touch-pan-y'][class*='overflow-y-auto']\")].some((each) => each.clientHeight > 0 && each.querySelectorAll('button').length >= 28)",
        90_000,
      );
      await untilTrue(
        tab,
        "[...document.querySelectorAll(\"[role=group][aria-label$='캘린더']\")].every((group) => group.getAttribute('aria-busy') === 'false')",
      );
      await tab.evaluate(
        `new Promise((done) => { const scroller = [...document.querySelectorAll("[class*='touch-pan-y'][class*='overflow-y-auto']")].find((each) => each.clientHeight > 0); let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
      );
      return tab;
    },
    openWhen: async (path, width, height, ready, before) => {
      const tab = await newTab();
      await tab.viewport(width, height);
      if (before !== undefined) await tab.beforeLoad(before);
      await tab.goto(`${origin}${path}`);
      await untilTrue(tab, ready, 90_000);
      return tab;
    },
    openCalendar: async (width, height, month) => {
      const tab = await newTab();
      await tab.viewport(width, height);
      await tab.goto(`${origin}/calendar${month === undefined ? "" : `?m=${month}`}`);
      await untilTrue(
        tab,
        "document.querySelectorAll(\"[role=group][aria-label$='캘린더'] button\").length >= 28",
        90_000,
      );
      // the mock's reads have come: the cells of the months in the window are drawn once, with what they hold
      await untilTrue(
        tab,
        "[...document.querySelectorAll(\"[role=group][aria-label$='캘린더']\")].length > 0 && [...document.querySelectorAll(\"[role=group][aria-label$='캘린더']\")].every((group) => group.getAttribute('aria-busy') === 'false')",
      );
      // and the scroll that puts the month asked for at the top has come to rest
      await tab.evaluate(
        `new Promise((done) => { const scroller = [...document.querySelectorAll("[class*='touch-pan-y'][class*='overflow-y-auto']")].find((each) => each.clientHeight > 0); let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
      );
      return tab;
    },
    openSomeday: async (width, height) => {
      const tab = await newTab();
      await tab.viewport(width, height);
      await tab.goto(`${origin}/someday`);
      // the list's handles and the place column's hours are drawn
      await untilTrue(
        tab,
        'document.querySelector("[data-slot=day-scroll]") !== null && document.querySelectorAll("[data-slot=someday-rows] [data-slot=row-grip]").length > 0',
        90_000,
      );
      // the scroll that opens the hours has come to rest
      await tab.evaluate(
        `new Promise((done) => { const scroller = document.querySelector('[data-slot=day-scroll]'); let last = -1; let still = 0; const look = () => { still = scroller.scrollTop === last ? still + 1 : 0; last = scroller.scrollTop; if (still >= 20) done(true); else requestAnimationFrame(look); }; look(); })`,
      );
      return tab;
    },
    closeTabs,
    fresh: async () => {
      await closeTabs();
      await browser.renew();
    },
    quit: async () => {
      await closeTabs()
        .finally(() => browser.quit())
        .finally(() => server.kill());
    },
  };
};
