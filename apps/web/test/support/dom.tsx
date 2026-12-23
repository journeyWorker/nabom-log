/**
 * The app opened in a test the way a person opens it: the real providers and routes (`app/bootstrap.tsx`), the real
 * Dexie outbox on a fake IndexedDB, and the mock server answering `fetch` (MSW in Node). A test calls `useApp()` once at
 * its top, then `await openApp("/calendar")`; it presses and reads through `screen` and `user` by role and accessible name.
 *
 * Each `openApp` is one launch of the app: its modules are read anew (a closed app keeps nothing in memory), while what
 * the device keeps (`localStorage`, IndexedDB) and the server's memory stay, so a second `openApp` in a test is the app
 * closed and opened again. Before each test the device is empty and the server is the default seeded one.
 */
import "./dom-env.ts";
import { onlineManager } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  vi,
  type MockInstance,
} from "vite-plus/test";
import type { FailureCode } from "@nabom/contract";
import { failure, ok } from "../../mocks/envelope.ts";
import type { OutboxRow, RejectedRow } from "~/shared/outbox/db.ts";
import { loadRepeatDays } from "~/entities/plan-item/model/repeat-days.ts";
import { forgetLineDraftsAhead } from "~/shared/outbox/line-drafts-ahead.ts";
import { releaseApplied } from "~/shared/outbox/settling.ts";
import { deviceOf, deviceTables, emptyDevice, rowsInTable } from "./device-store.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, todayOf } from "~/shared/lib/dates.ts";
import { handlers } from "../../mocks/handlers.ts";
import type { Scenario } from "../../mocks/scenario.ts";
import { getState, resetState, save, type MockState } from "../../mocks/store.ts";
import { device } from "./dom-env.ts";

export { device, screen, waitFor, within };

const SCENARIO_KEY = "nabom.mock.scenario";
const server = setupServer(...handlers);
let closeLaunch: (() => void) | undefined;
/** Resolves once the open launch's own connection to the device's store has done what was asked of it before: none while no launch is open. */
let storeIsQuiet: (() => Promise<unknown>) | undefined;

/** The mock server's memory as the test sees it. */
export const mockState = (): MockState => getState(todayOf());

export interface ServerOptions {
  /** What the mock server does (`reject`, `error`, `offline` …); `default` answers as a server that works. */
  readonly scenario?: Scenario;
  /** The account starts with nothing in it. */
  readonly empty?: boolean;
  /** Called with the server's memory after it is made and before the app opens: put a state in it. */
  readonly seed?: (state: MockState) => void;
}

/** Puts the server in the state a test needs. Calling it again starts the server's memory over. */
export const serverIs = (options: ServerOptions = {}): MockState => {
  const scenario = options.scenario ?? "default";
  localStorage.setItem(SCENARIO_KEY, scenario);
  const state = resetState(todayOf(), options.empty === true);
  if (scenario === "signed-out") state.session = "none";
  if (scenario === "operator") state.session = "operator";
  options.seed?.(state);
  save();
  return state;
};

/** The mock server answers the way `scenario` says from now on (the memory is kept). */
export const serverDoes = (scenario: Scenario): void =>
  localStorage.setItem(SCENARIO_KEY, scenario);

const setOnLine = (on: boolean): void => {
  Object.defineProperty(navigator, "onLine", { value: on, configurable: true });
  onlineManager.setOnline(on);
  window.dispatchEvent(new Event(on ? "online" : "offline"));
};

/** The device has no connection as the browser says it (the mock server still answers, as a reviewer's emulation does). */
export const goOffline = (): void => setOnLine(false);

/** The connection is back. */
export const goOnline = (): void => setOnLine(true);

/** The browser says there is no connection and nothing reaches the server: airplane mode. */
export const cutConnection = (): void => {
  serverDoes("offline");
  goOffline();
};

/** The connection is back and the server answers as one that works. */
export const restoreConnection = (): void => {
  serverDoes("default");
  goOnline();
};

/** Every request that reached the network (the mock server saw it), as `METHOD /path`, in the order sent. */
const sentRequests: Array<string> = [];
/** The same, with what a read was asked (the body of a QUERY): `METHOD /path body`. */
const sentBodies: Array<string> = [];
server.events.on("request:start", ({ request }) => {
  const line = `${request.method} ${new URL(request.url).pathname}`;
  sentRequests.push(line);
  const mine = sentBodies.length;
  sentBodies.push(line);
  if (request.method === "QUERY" || request.method === "POST")
    void request
      .clone()
      .text()
      .then((body) => {
        sentBodies[mine] = `${line} ${body}`;
      })
      .catch(() => undefined);
});

/** What the device sent over the network since the last `forgetSentRequests`. */
export const requestsSent = (): ReadonlyArray<string> => [...sentRequests];

/** What the device sent over the network, each with what it asked (the order is the order sent; a body is there once it has been read). */
export const requestsAsked = (): ReadonlyArray<string> => [...sentBodies];

/** From here on `requestsSent` lists only what is sent next. */
export const forgetSentRequests = (): void => {
  sentRequests.length = 0;
  sentBodies.length = 0;
};

/** Another person is the one the server says is signed in (until the test ends). */
export const serverSaysViewerIs = (viewer: { id: string; name: string }): void =>
  server.use(http.get("*/v1/whoami", () => ok({ ...viewer, operator: false })));

/** The server answers as `handlers` say (until the test ends), before the mock does: a test that needs one route to fail or to be told apart. */
export const serverUses = (...handlers: Parameters<typeof server.use>): void =>
  server.use(...handlers);

/** Whatever a test made the server do on top of the mock (who is signed in, which keys are old) is taken back. */
export const serverBackToMock = (): void => server.resetHandlers();

/** The server cannot finish a sign-out (it answers with a failure of its own). */
export const serverSignOutFails = (): void =>
  server.use(http.post("*/api/auth/sign-out", () => new HttpResponse(null, { status: 503 })));

/** The server answers every read and cannot take a write now (503, which is worth another try): what is sent waits on the device. */
export const serverCannotTakeWrites = (): void =>
  server.use(
    http.all("*/v1/*", ({ request }) =>
      request.method === "GET" || request.method === "QUERY"
        ? undefined
        : failure({ code: "STORE_UNAVAILABLE", message: "the store did not answer" }),
    ),
  );

/** What a test did to the device's store; put back after each test. */
const damage: Array<MockInstance> = [];

/** The device's storage is full: a write cannot be put on it. */
export const deviceIsFull = (): void => {
  damage.push(
    vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(() => {
      throw new DOMException("the storage is full", "QuotaExceededError");
    }),
  );
};

/** The device's store does not answer when the photos waiting to go are asked for (a part of the records' list); `deviceReadsAgain` lets it. */
export const deviceCannotReadPhotos = (): void => {
  // the base class every database's tables derive from: the one `where` all of them share
  const tables = Object.getPrototypeOf(Object.getPrototypeOf(deviceTables().photos)) as {
    where: (this: { name: string }, ...args: Array<unknown>) => unknown;
  };
  const where = tables.where;
  damage.push(
    vi.spyOn(tables, "where").mockImplementation(function (
      this: { name: string },
      ...args: Array<unknown>
    ) {
      if (this.name === "photos")
        throw new DOMException("the store did not answer", "UnknownError");
      return where.apply(this, args);
    }),
  );
};

/**
 * The app's open store keeps no row of the outbox until `answer()`: a store that does not answer (its database waits
 * for a connection that does not let go), as a write sees it. What asks the store for a transaction or an add on the
 * outbox waits, and begins when the store answers, as Dexie's does when its database opens. What the page keeps of
 * itself (its draft) goes on as it was.
 */
export const deviceStopsAnswering = async (): Promise<{ readonly answer: () => void }> => {
  // dynamic on purpose, as `openApp`'s are: the store is the open launch's own
  const { openStore } = await import("~/shared/outbox/db.ts");
  const store = openStore()?.store;
  if (store === undefined) throw new Error("the app has no store open to stop");
  const { promise: answered, resolve } = Promise.withResolvers<void>();
  // the store's own methods, taken before they are replaced; the casts are Dexie's overloads, which one signature cannot say
  const transaction = store.transaction.bind(store) as (
    ...asked: Array<unknown>
  ) => Promise<unknown>;
  const add = store.outbox.add.bind(store.outbox) as (...asked: Array<unknown>) => Promise<unknown>;
  damage.push(
    vi
      .spyOn(store, "transaction")
      .mockImplementation(((...asked: Array<unknown>) =>
        answered.then(() => transaction(...asked))) as never),
    vi
      .spyOn(store.outbox, "add")
      .mockImplementation(((...asked: Array<unknown>) =>
        answered.then(() => add(...asked))) as never),
  );
  return { answer: resolve };
};

export const deviceReadsAgain = (): void => {
  for (const spy of damage.splice(0)) spy.mockRestore();
};

/**
 * The server cannot answer the reads whose body holds `text` (`"placement":"someday"` is the list of what waits in
 * 언젠가), with a failure of its own (`code`: the store that does not answer, by default; `QUERY_INVALID` is a 422);
 * every other read and write goes on to the mock. `failed()` is how many reads it refused so far.
 */
export const serverFailsReadsOf = (
  text: string,
  code: FailureCode = "STORE_UNAVAILABLE",
): { readonly failed: () => number } => {
  let refused = 0;
  server.use(
    http.all("*/v1/*", async ({ request }) => {
      if (request.method !== "QUERY" || !(await request.clone().text()).includes(text))
        return undefined;
      refused += 1;
      return failure({ code, message: "the server refused the read" });
    }),
  );
  return { failed: () => refused };
};

/**
 * The first `times` times the server is asked for a read it is not reached (the connection that was there has just
 * changed under the socket the browser kept: the request ends as one that went nowhere); asked the same read again it
 * answers as the mock does. `failed()` is how many requests were lost so.
 */
export const serverLosesEachReadFirst = (times: number): { readonly failed: () => number } => {
  const asked = new Map<string, number>();
  let lost = 0;
  server.use(
    http.all("*/v1/*", async ({ request }) => {
      if (request.method !== "GET" && request.method !== "QUERY") return undefined;
      const read = `${request.method} ${request.url} ${await request.clone().text()}`;
      const before = asked.get(read) ?? 0;
      asked.set(read, before + 1);
      if (before >= times) return undefined;
      lost += 1;
      return HttpResponse.error();
    }),
  );
  return { failed: () => lost };
};

/**
 * Every answer of the server takes `ms` more (reads and writes alike), the way a server on a slow line does: what a
 * screen draws while its write is on the way, and while the reads after it are, can be watched. The mock answers after.
 */
export const serverTakesTime = (ms: number): void =>
  server.use(
    http.all("*/v1/*", async () => {
      await delay(ms);
      return undefined;
    }),
  );

/**
 * The first `times` reads of the weather answer with no days, after `ms` (the server that has not taken a place just chosen
 * yet, or answers late); the next ones are the mock's. `given()` is how many were answered so.
 */
export const serverGivesNoDaysFirst = (times: number, ms = 0): { readonly given: () => number } => {
  let given = 0;
  server.use(
    http.all("*/v1/weather-days", async ({ request }) => {
      if (request.method !== "QUERY" || given >= times) return undefined;
      given += 1;
      if (ms > 0) await delay(ms);
      return ok({ items: [] });
    }),
  );
  return { given: () => given };
};

const KEY_KEPT_FOR = 89 * 24 * 60 * 60 * 1000;

/** The server refuses a write whose key was made more than 89 days ago, as the real one does (`OPERATION_EXPIRED`); newer keys go on to the mock. */
export const serverRefusesOldKeys = (): void =>
  server.use(
    http.all("*/v1/*", ({ request }) => {
      const key = request.headers.get("Idempotency-Key");
      if (key === null) return undefined;
      const madeAt = Number.parseInt(key.replaceAll("-", "").slice(0, 12), 16);
      return Date.now() - madeAt > KEY_KEPT_FOR
        ? failure({
            code: "OPERATION_EXPIRED",
            message: "the key is older than its record is kept",
          })
        : undefined;
    }),
  );

const CACHE_META = "nabom-query-meta";

type CacheRowOnDevice = { key: string; value: string; at?: number };

/** The rows of the reads the device keeps for a closed app (a row for each read), in whichever store has them. */
const savedRows = async (): Promise<ReadonlyArray<CacheRowOnDevice>> =>
  ((await rowsInTable("queryCache")) as ReadonlyArray<CacheRowOnDevice>).filter((row) =>
    row.key.startsWith("q:"),
  );

/** The reads the device keeps for a closed app as text, in whichever store has them (empty when it keeps none). */
const savedReads = async (): Promise<string> =>
  (await savedRows()).map((row) => row.value).join("\n");

/**
 * The reads the screens of the open launch asked for have landed (none is on its way): what a person has seen is what
 * was read, and a read still on its way is not one that a closed app can show.
 */
export const untilReadsHaveLanded = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own
  const { queryClient } = await import("~/app/query-client.ts");
  await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 4000, interval: 5 });
};

/**
 * Waits until the device's copy of the reads holds `text`, as a person leaves the app (`leaveApp`) once the reads the
 * screens asked for have landed: the calendar's month comes after the day's, and a copy that holds the day is not yet
 * the copy of what the person saw.
 */
export const waitUntilSaved = async (text: string): Promise<void> => {
  await untilReadsHaveLanded();
  await leaveApp();
  await waitFor(async () => expect(await savedReads()).toContain(text), { timeout: 4000 });
};

/** Whether the device's copy of the reads holds `text` now. */
export const deviceHolds = async (text: string): Promise<boolean> =>
  (await savedReads()).includes(text);

/**
 * Every read the device kept was made long ago: the next open shows them and asks the server again (a read is fresh for
 * 30 seconds, and a test that opens the app twice in a moment would otherwise never ask).
 */
export const keptReadsAreOld = async (): Promise<void> => {
  // the app is left first: what it had read and not yet saved is saved before the rows are aged, not over them
  await leaveApp();
  const rows = (await rowsInTable("queryCache")) as ReadonlyArray<CacheRowOnDevice>;
  const meta = rows.find((each) => each.key === CACHE_META);
  const reads = rows.filter((row) => row.key.startsWith("q:"));
  if (reads.length === 0 || meta === undefined) throw new Error("the device keeps no reads to age");
  const { owner } = JSON.parse(meta.value) as { owner: string };
  // a day ago: past the 30 seconds a read is fresh, well inside the 30 days a kept read is shown for (`KEEP_FOR`)
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  await deviceOf(owner).queryCache.bulkPut(
    reads.map((row) => ({
      ...row,
      at: dayAgo,
      value: row.value.replace(/"dataUpdatedAt":\d+/g, `"dataUpdatedAt":${dayAgo}`),
    })),
  );
};

/** The app was last opened `days` ago, as far as the device's copy of the reads knows. */
export const lastOpenedDaysAgo = async (days: number): Promise<void> => {
  // the app is left first, as above: its save stamps the copy as opened now, which must not come after this
  await leaveApp();
  const row = (
    (await rowsInTable("queryCache")) as ReadonlyArray<{ key: string; value: string }>
  ).find((each) => each.key === CACHE_META);
  if (row === undefined) throw new Error("the device keeps no reads to age");
  const meta = JSON.parse(row.value) as { owner: string; version: string; openedAt: number };
  await deviceOf(meta.owner).queryCache.put({
    key: CACHE_META,
    value: JSON.stringify({ ...meta, openedAt: Date.now() - days * 24 * 60 * 60 * 1000 }),
  });
};

/**
 * Registers what every test of a screen needs: the mock server on `fetch` (the paths the web writes are relative; a
 * request is given the origin of the page), an empty device and the default server before each test, and the
 * clean-up after it.
 */
export const useApp = (): void => {
  /* the app loads it once its first screen is drawn (`main.tsx`, which these tests do not run) */
  beforeAll(loadRepeatDays);
  beforeAll(() => {
    server.listen();
    const patched = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      patched(
        typeof input === "string" && input.startsWith("/") ? `${location.origin}${input}` : input,
        init,
      )) as typeof fetch;
  });
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    serverIs();
  });
  afterEach(async () => {
    // the screens are unmounted first: what they write as they close (a draft, a text still being typed) goes to a store still open
    cleanup();
    // what the app drew of the writes the server applied is the page's own: the next test is another page
    releaseApplied(() => true);
    // and the words of the writing lines it read ahead
    forgetLineDraftsAhead();
    closeLaunch?.();
    storeIsQuiet = undefined;
    deviceReadsAgain();
    server.resetHandlers();
    device.reduceMotion(false);
    device.standalone(false);
    device.wide(false);
    setOnLine(true);
    await emptyDevice();
  });
  afterAll(() => server.close());
};

export interface Opened {
  readonly user: UserEvent;
}

/**
 * A person leaves the app (swipes it away, goes to another one): the page is hidden and then left (`visibilitychange`,
 * `pagehide`, the two things a device says of it). The app answers by saving the reads that landed since its last save
 * at once and not a second later (`restoreQueryCache`), because a closed app shows the last copy that was saved. A test
 * that says the device keeps what was seen, and then opens the app again, leaves it so: the copy of the closed app is
 * not whatever the timer had reached.
 */
export const leaveApp = async (): Promise<void> => {
  act(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    window.dispatchEvent(new Event("pagehide"));
  });
  // the save is a transaction of the app's own connection: a read through it is asked after it, so it answers after it (a store that does not answer is not waited for)
  await Promise.race([storeIsQuiet?.(), delay(2000)]);
};

/**
 * One launch of the app at `path`: what was open is left as a person leaves it (`leaveApp`: what it read is saved, as a
 * closed app shows the last copy that was saved) and closed first. A test that means time passed between two launches
 * says so (`keptReadsAreOld`): a read the device kept from a moment ago is fresh, and is not asked again. It returns
 * when the router has done its first load, so the frame drawn while the app opens is gone (the frame goes the moment the
 * person is read: `pendingMinMs: 0`). A test's own clocks (the second a `findBy…` waits) start here. What the device kept
 * is drawn at once and the server's answers can still redraw a part of it: a test that clicks what an answer may replace
 * waits for them first (`untilReadsHaveLanded`). A test of that frame itself says `{ frame: true }` and gets the launch as it begins.
 */
export const openApp = async (
  path = "/",
  options: { readonly frame?: boolean } = {},
): Promise<Opened> => {
  if (storeIsQuiet !== undefined) await leaveApp();
  storeIsQuiet = undefined;
  cleanup();
  closeLaunch?.();
  window.history.replaceState(null, "", path);
  // dynamic on purpose: the modules are read anew for each launch (a closed app keeps nothing in memory), which a static import cannot do
  vi.resetModules();
  const { Providers } = await import("~/app/bootstrap.tsx");
  const { startSession } = await import("~/app/session.ts");
  const launched = await import("~/shared/outbox/db.ts");
  // as `main.tsx` does before the first screen: the device's store is the last person's, what it kept is read back, then every read is kept again
  const { startDevice } = await import("~/app/start-device.ts");
  const start = await startDevice();
  const endSession = startSession();
  closeLaunch = () => {
    endSession();
    // a closed app saves nothing more: its store is closed, so its late writes of the kept reads go nowhere
    launched.closeDeviceStore();
  };
  storeIsQuiet = () => launched.openStore()?.store.queryCache.count() ?? Promise.resolve();
  const user = userEvent.setup();
  render(<Providers start={start} />);
  if (options.frame !== true) {
    // dynamic on purpose, as above: this launch's router
    const { router } = await import("~/app/router.tsx");
    await waitFor(
      () => {
        expect(router.state.resolvedLocation).toBeDefined();
        expect(router.state.status).toBe("idle");
      },
      { timeout: 10_000, interval: 10 },
    );
  }
  return { user };
};

/** The page of a plan of the seeded account (the one that is on a day), by its title: what a test opens to be on a plan's page. */
export const pageOfPlan = (title = "방 정리"): string => {
  const item = mockState().items.find((each) => each.title === title);
  if (item === undefined || item.placement.kind !== "date")
    throw new Error(`the seed has no plan ${title} on a day`);
  return `/day/${item.placement.on}/items/${item.id}`;
};

/** Goes to an address inside the open app, as a link of it does (the app is not opened again): what a screen keeps in memory stays. */
export const goTo = async (to: string): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: this launch's router
  const { router } = await import("~/app/router.tsx");
  await act(async () => {
    await router.navigate({ to } as never);
  });
};

/** Time for what a screen is still reading or moving to land, before a test says that something is not there. */
export const settle = (ms = 400): Promise<void> =>
  act(() => new Promise<void>((done) => setTimeout(done, ms)));

/** The writes the device holds that the server has not got, in the order they were written (whoever's they are). */
export const waitingWrites = async (): Promise<ReadonlyArray<OutboxRow>> =>
  (await rowsInTable("outbox")) as ReadonlyArray<OutboxRow>;

/**
 * The writes a test pressed have been sent and the reads that follow them have landed: nothing on the screen changes
 * because of them any more. A test that watches the screen waits for this before it says what the screen did.
 */
export const untilSettled = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the query client is the open launch's own, not the one this file read first
  const { queryClient } = await import("~/app/query-client.ts");
  await waitFor(
    async () => {
      expect(requestsSent().some((request) => !/^(GET|QUERY) /.test(request))).toBe(true);
      expect(await waitingWrites()).toEqual([]);
      expect(queryClient.isFetching()).toBe(0);
    },
    { timeout: 8000, interval: 5 },
  );
  await settle(600);
};

/** The writes the server refused, kept on the device. */
export const refusedWrites = async (): Promise<ReadonlyArray<RejectedRow>> =>
  (await rowsInTable("rejected")) as ReadonlyArray<RejectedRow>;

/** The day tab's screen of a day (any day when none is named): the main that carries the date's name, as it is drawn: the band holds what has no time past the third behind `N개 더`. */
export const theDayAsDrawn = (date?: string): Promise<HTMLElement> =>
  screen.findByRole("main", {
    name: date === undefined ? /\d+월 \d+일 .요일$/ : formatFullDate(date),
  });

/**
 * The day's page, with every row of it on the screen: once the day is read (its line to write one is there) what the band
 * folded under `N개 더` is opened out. The tests that read the rows by their titles do not care how many the band shows
 * at first; the ones that do (`app.day.*`) take the page as it is drawn (`theDayAsDrawn`). A day that cannot be read
 * has nothing folded, and is returned after a moment.
 */
export const theDay = async (date?: string): Promise<HTMLElement> => {
  const day = await theDayAsDrawn(date);
  await waitFor(
    () => {
      const more = within(day).queryByRole("button", { name: /^\d+개 더$/ });
      if (more !== null) {
        act(() => more.click());
        return;
      }
      expect(within(day).queryByRole("textbox", { name: m.day_add() })).not.toBeNull();
    },
    { timeout: 1500 },
  ).catch(() => undefined);
  return day;
};

/** A control that cannot be pressed: disabled, or told so (`aria-disabled`, `data-disabled`). */
export const isDisabled = (element: HTMLElement): boolean =>
  (element as HTMLButtonElement).disabled ||
  element.getAttribute("aria-disabled") === "true" ||
  element.hasAttribute("data-disabled");
