/**
 * Several windows of the app on one device, in a real browser (`support/browser.ts`): tabs of one Chrome share its
 * IndexedDB and its locks as the installed app beside two browser tabs do. The app's own modules (`support/window-probe.ts`:
 * `openDevice`, `enqueue`, `flush`) are built for the browser and run in each tab; the server is a fake one that records
 * what it is sent and answers a request when the test lets it. A tab of the old build holds the old database `nabom`
 * throughout. Nothing here waits for a time to pass: the test goes on when the server has the request, or the page its answer.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { launchBrowser, type Browser, type Tab } from "./support/browser.ts";

const web = new URL("../", import.meta.url);

/** The key of each write the server was sent, in the order it came. */
const received: Array<string> = [];

/** The next request is held by the server until `released`; `arrived` says it is there. */
interface Held {
  readonly arrive: () => void;
  readonly released: Promise<void>;
}
let held: Held | undefined;
/** Requests the server holds when the test ends: they are let go with their connection. */
const open: Array<ServerResponse> = [];

let probe = "";
let folder = "";
let origin = "";
let stopServer: (() => Promise<void>) | undefined;
let browser: Browser | undefined;
const tabs: Array<Tab> = [];

const PAGE = `<!doctype html><meta charset="utf-8"><title>window</title><script src="/probe.js"></script>`;

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "nabom-windows-"));
  // the app's own modules, for the browser: the alias `~` is the app's `src` as its tsconfig says
  execFileSync(
    "bun",
    [
      "build",
      "test/support/window-probe.ts",
      "--outfile",
      join(folder, "probe.js"),
      "--target=browser",
      "--format=iife",
    ],
    { cwd: fileURLToPath(web), stdio: "pipe" },
  );
  probe = readFileSync(join(folder, "probe.js"), "utf8");

  const server = createServer(async (request, response) => {
    const path = request.url ?? "/";
    if (path.startsWith("/v1/")) {
      received.push(String(request.headers["idempotency-key"] ?? ""));
      const mine = held;
      held = undefined;
      if (mine !== undefined) {
        open.push(response);
        mine.arrive();
        await mine.released;
      }
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ ok: true, data: null, meta: { requestId: "req_fake" } }));
      return;
    }
    if (path === "/probe.js") {
      response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      response.end(probe);
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(PAGE);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stopServer = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  browser = await launchBrowser();
}, 60_000);

afterAll(async () => {
  for (const response of open) response.destroy();
  for (const tab of tabs) await tab.close().catch(() => undefined);
  await browser?.quit();
  await stopServer?.();
  rmSync(folder, { recursive: true, force: true });
});

/** From now on the next request the server is sent waits: `arrived` is there when it has come, and `release` answers it (never, for a window that is stuck). */
const holdNextRequest = (): { arrived: Promise<void>; release: () => void } => {
  const { promise: arrived, resolve: arrive } = Promise.withResolvers<void>();
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  held = { arrive, released };
  return { arrived, release };
};

/** A tab of the app's origin whose page has loaded the probe (the page's own `load` says so). */
const windowOf = async (): Promise<Tab> => {
  if (browser === undefined) throw new Error("no browser");
  const tab = await browser.newTab();
  tabs.push(tab);
  await tab.goto(`${origin}/`);
  const loaded = await tab.evaluate<string>(
    "new Promise((resolve) => { const done = () => resolve(`${location.origin} ${typeof window.probe}`); document.readyState === 'complete' ? done() : window.addEventListener('load', done, { once: true }); })",
  );
  expect(loaded).toBe(`${origin} object`);
  return tab;
};

interface Opened {
  readonly result: string;
  readonly open: boolean;
}
interface Written {
  readonly keys: ReadonlyArray<string>;
}

describe("app.offline.26: windows of one device in a real browser", () => {
  test("app.offline.26: with a tab of the old build holding the old database, every window opens the store in time and writes to it, one window sends, and no write is lost", async () => {
    // the person the device is for, and the tab of the old build that holds `nabom` and does not let go
    const old = await windowOf();
    await old.evaluate(
      `localStorage.setItem("nabom.lastViewer", ${JSON.stringify(JSON.stringify({ id: "usr_g1", name: "g", operator: false }))})`,
    );
    await old.evaluate("probe.hold()");

    // two windows of the app open after it: each opens its store whatever the old database does (a window that waited for it would not return), and says the old database is held
    const first = await windowOf();
    const second = await windowOf();
    const openedFirst = await first.evaluate<Opened>("probe.open()");
    const openedSecond = await second.evaluate<Opened>("probe.open()");
    for (const opened of [openedFirst, openedSecond]) {
      expect(opened.result).toBe("held");
      expect(opened.open).toBe(true);
    }

    // what a person writes in either is kept (a store that did not answer would end the write as not kept after 5 seconds, not return keys)
    const wroteFirst = await first.evaluate<Written>(`probe.write("first", 15)`);
    const wroteSecond = await second.evaluate<Written>(`probe.write("second", 15)`);
    const written = [...wroteFirst.keys, ...wroteSecond.keys];
    expect(written).toHaveLength(30);

    // one window is sending (its first request is at the server): the browser's lock has the other find it so
    const firstRequest = holdNextRequest();
    const sending = first.evaluate<string>("probe.flush(false)");
    // the window that does not send listens to the one that does: the rows it has on the device change, and the sender says what the server applied
    await second.evaluate("probe.watch(30)");
    await firstRequest.arrived;
    expect(await second.evaluate<string>("probe.flush(false)")).toBe("elsewhere");
    firstRequest.release();
    expect(await sending).toBe("idle");

    // the window that did not send is told by the browser (a live query of the store) that nothing waits any more, and by the sender which keys the server applied
    const told = await second.evaluate<{ counts: Array<number>; heard: Array<string> }>(
      "probe.watched()",
    );
    expect(told.counts[0]).toBe(30);
    expect(told.counts.at(-1)).toBe(0);
    expect(told.heard.toSorted()).toEqual(written.toSorted());
    expect(await second.evaluate<string>("probe.flush(false)")).toBe("idle");

    // the server heard each write once, in the order written by the two; the device keeps none and refused none
    expect(received.toSorted()).toEqual(written.toSorted());
    expect(received).toHaveLength(30);
    expect(await first.evaluate("probe.counts()")).toEqual({ outbox: 0, rejected: 0 });
    expect(await second.evaluate("probe.counts()")).toEqual({ outbox: 0, rejected: 0 });

    // a window that never finishes sending (its request is never answered) loses the lock to the one that takes it
    const stuck = await first.evaluate<Written>(`probe.write("stuck", 1)`);
    const key = stuck.keys[0] ?? "";
    received.length = 0;
    const lost = holdNextRequest();
    const frozen = first.evaluate<string>("probe.flush(false)");
    await lost.arrived;
    expect(await second.evaluate<string>("probe.flush(false)")).toBe("elsewhere");
    expect(await second.evaluate<string>("probe.flush(true)")).toBe("idle");
    expect(received).toEqual([key, key]);
    expect(await frozen).toBe("elsewhere");
    expect(await second.evaluate("probe.counts()")).toEqual({ outbox: 0, rejected: 0 });
  }, 90_000);
});
