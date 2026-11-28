/**
 * One device with several windows, in a real browser: a Chrome of its own (`browser.ts`), the app's store modules built
 * for it (`window-probe.ts`), and a server that records what it is sent and answers a request when the test lets it.
 * Each test makes its own lab, so what one test leaves on the device is not the next test's device.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vite-plus/test";
import { launchBrowser, type Tab } from "./browser.ts";

const web = new URL("../../", import.meta.url);

const PAGE = `<!doctype html><meta charset="utf-8"><title>window</title><script src="/probe.js"></script>`;

/**
 * Counts the transactions a page starts on any database, in `__started` (read through `probe.started()`): it runs ahead
 * of the page's own scripts, since a database connection keeps the `transaction` it was opened with.
 */
export const COUNT_STARTED = `(() => {
  globalThis.__started = 0;
  const proto = IDBDatabase.prototype;
  const start = proto.transaction;
  Object.defineProperty(proto, "transaction", {
    configurable: true,
    writable: true,
    value: function (...args) {
      globalThis.__started += 1;
      return start.apply(this, args);
    },
  });
})()`;

/** The app's own modules, for the browser: the alias `~` is the app's `src` as its tsconfig says. Built once for every lab. */
let probe: string | undefined;
const probeSource = (): string => {
  if (probe !== undefined) return probe;
  const folder = mkdtempSync(join(tmpdir(), "nabom-probe-"));
  try {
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
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return probe;
};

/** The person the device is for: the mark `nabom.lastViewer` names in this origin's storage. */
const VIEWER = JSON.stringify({ id: "usr_g1", name: "g", operator: false });

export interface Lab {
  /** The key of each write the server was sent, in the order it came. */
  readonly received: Array<string>;
  /** From now on the next request the server is sent waits: `arrived` is there when it has come, and `release` answers it (never, for a window that is stuck). */
  readonly holdNextRequest: () => { arrived: Promise<void>; release: () => void };
  /**
   * A window of the app's origin whose page has loaded the probe: a tab of the browser's window, or a window of its own
   * (`window`, as the installed app is). `before` runs in the page ahead of the probe.
   */
  readonly windowOf: (options?: {
    readonly window?: boolean;
    readonly before?: string;
  }) => Promise<Tab>;
  readonly quit: () => Promise<void>;
}

export const openLab = async (): Promise<Lab> => {
  const source = probeSource();
  const received: Array<string> = [];
  let held: { arrive: () => void; released: Promise<void> } | undefined;
  /** Requests the server holds when the test ends: they are let go with their connection. */
  const open: Array<ServerResponse> = [];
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
      response.end(source);
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(PAGE);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const browser = await launchBrowser();
  const tabs: Array<Tab> = [];

  return {
    received,
    holdNextRequest: () => {
      const { promise: arrived, resolve: arrive } = Promise.withResolvers<void>();
      const { promise: released, resolve: release } = Promise.withResolvers<void>();
      held = { arrive, released };
      return { arrived, release };
    },
    windowOf: async (options = {}) => {
      const tab = await browser.newTab({ window: options.window === true });
      tabs.push(tab);
      if (options.before !== undefined) await tab.beforeLoad(options.before);
      await tab.goto(`${origin}/`);
      const loaded = await tab.evaluate<string>(
        "new Promise((resolve) => { const done = () => resolve(`${location.origin} ${typeof window.probe}`); document.readyState === 'complete' ? done() : window.addEventListener('load', done, { once: true }); })",
      );
      expect(loaded).toBe(`${origin} object`);
      await tab.evaluate(`localStorage.setItem("nabom.lastViewer", ${JSON.stringify(VIEWER)})`);
      return tab;
    },
    quit: async () => {
      for (const response of open) response.destroy();
      for (const tab of tabs) await tab.close().catch(() => undefined);
      await browser.quit();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
};
