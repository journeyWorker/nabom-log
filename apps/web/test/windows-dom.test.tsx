// @vitest-environment jsdom
/**
 * Several windows of the app on one device (the installed app beside two browser tabs): each has its own modules and
 * all of them have the one IndexedDB, the one server and (where the browser has them) the one lock. A window here is
 * `vi.resetModules()` and a new read of the outbox's modules, as a second tab reads them anew. Nothing a person wrote
 * is lost whichever windows send, and the server hears each write by its key.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
// before the store: dexie reads the page's IndexedDB when it is first imported, and the support puts a fake one in the page
import { emptyDevice, rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import { liveQuery } from "dexie";
import type { OutboxRow } from "~/shared/outbox/db.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { distinctDay } from "./support/distinct-day.ts";
import { installLocks, removeLocks } from "./support/locks.ts";

const OWNER = SEED_OWNER;
const today = todayOf();

type Answer = "ok" | "refuse" | "hang";

/** What the server heard: the key of each request, in the order it came. */
const calls: Array<string | null> = [];
/** What the windows' flushes were told: the rows the server applied and the rows it refused, whichever window said so. */
const applied: Array<string> = [];
const refused: Array<string> = [];
const hung: Array<(reason: Error) => void> = [];

const envelope = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * The server answers `answer(n)` to the nth request, once `together` requests are in: the windows that send at the same
 * time have all read the row before any of them hears an answer. A request that "hangs" is never answered (the
 * browser's `fetch` on a socket that is dead), and ends when it is aborted.
 */
const serve = (answer: (n: number) => Answer, together = 1): void => {
  const { promise: arrived, resolve } = Promise.withResolvers<void>();
  vi.stubGlobal("fetch", async (_: RequestInfo | URL, init?: RequestInit) => {
    const n = calls.push(new Headers(init?.headers).get("Idempotency-Key")) - 1;
    if (calls.length >= together) resolve();
    await arrived;
    if (answer(n) === "hang") {
      const { promise, reject } = Promise.withResolvers<Response>();
      hung.push(reject);
      init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      return promise;
    }
    // the other windows have their turn between the answers
    const { promise: turn, resolve: next } = Promise.withResolvers<void>();
    setImmediate(next);
    await turn;
    return answer(n) === "ok"
      ? envelope({ ok: true, data: null, meta: { requestId: "req_ok" } }, 200)
      : envelope(
          {
            ok: false,
            error: {
              code: "PLAN_ITEM_NOT_FOUND",
              message: "gone",
              hint: "gone",
              retryable: false,
            },
            meta: { requestId: "req_refused" },
          },
          404,
        );
  });
};

const hooks = {
  applied: (row: OutboxRow) => void applied.push(row.key),
  rejected: (row: OutboxRow) => void refused.push(row.key),
  stopped: () => undefined,
};

interface Window {
  readonly enqueue: (text: string) => Promise<OutboxRow>;
  readonly flush: (options?: { readonly steal?: boolean }) => Promise<string>;
  readonly outbox: () => Promise<number>;
  readonly onApplied: (listener: (row: OutboxRow) => void) => () => void;
}

const windows: Array<() => void> = [];

/** A window of the app: its own modules, its own connection to the person's store. */
const openWindow = async (): Promise<Window> => {
  vi.resetModules();
  // dynamic on purpose: each window reads the modules anew, which a static import cannot do
  const db = await import("~/shared/outbox/db.ts");
  const outbox = await import("~/shared/outbox/outbox.ts");
  const elsewhere = await import("~/shared/outbox/elsewhere.ts");
  db.openDeviceStore(OWNER);
  windows.push(db.closeDeviceStore);
  return {
    enqueue: (text) => outbox.enqueue(OWNER, "days.line", { id: distinctDay(text), text, today }),
    flush: (options) => outbox.flush(OWNER, hooks, options),
    outbox: () => db.deviceStore(OWNER).outbox.count(),
    onApplied: elsewhere.onAppliedElsewhere,
  };
};

/** The real event loop turns until `ready`: the stores answer by it. */
const until = async (ready: () => boolean): Promise<void> => {
  while (!ready()) {
    const { promise, resolve } = Promise.withResolvers<void>();
    setImmediate(resolve);
    await promise;
  }
};

beforeEach(() => {
  calls.length = 0;
  applied.length = 0;
  refused.length = 0;
});

afterEach(async () => {
  for (const reason of hung.splice(0)) reason(new Error("the test ended"));
  for (const close of windows.splice(0)) close();
  vi.unstubAllGlobals();
  removeLocks();
  await emptyDevice();
});

describe("app.offline.22: writes sent from several windows", () => {
  test("app.offline.22: with the lock, one window sends, the other waits its turn, and every write goes once in the order written", async () => {
    installLocks();
    serve(() => "ok");
    const a = await openWindow();
    const b = await openWindow();
    const written: Array<string> = [];
    for (let each = 0; each < 20; each += 1)
      written.push((await (each % 2 === 0 ? a : b).enqueue(`줄 ${each}`)).key);

    // both windows come online at the same moment
    const stops = await Promise.all([a.flush(), b.flush()]);
    expect([...stops].sort()).toEqual(["elsewhere", "idle"]);
    // one after the other (at the same moment one of them would again find the other sending), each finds nothing left to send
    expect(await b.flush()).toBe("idle");
    expect(await a.flush()).toBe("idle");

    // what the server heard is what was written, once each, in order; nothing is on the device, nothing was refused
    expect(calls).toEqual(written);
    expect(applied).toEqual(written);
    expect(await rowsIn(storeNameOf(OWNER), "outbox")).toEqual([]);
    expect(await rowsIn(storeNameOf(OWNER), "rejected")).toEqual([]);
    expect(refused).toEqual([]);
  });

  test("app.offline.22: with no lock (a browser without it) every window sends, and every write still reaches the server and none is refused", async () => {
    serve(() => "ok");
    const a = await openWindow();
    const b = await openWindow();
    const written: Array<string> = [];
    for (let each = 0; each < 20; each += 1)
      written.push((await (each % 2 === 0 ? a : b).enqueue(`줄 ${each}`)).key);

    expect(await Promise.all([a.flush(), b.flush()])).toEqual(["idle", "idle"]);

    // a key may reach the server twice (the server applies it once); no key is missing and no refusal was made of one
    const sent = [...new Set(calls)].filter((key): key is string => key !== null);
    expect(sent.sort((left, right) => left.localeCompare(right))).toEqual(
      [...written].sort((left, right) => left.localeCompare(right)),
    );
    expect(await rowsIn(storeNameOf(OWNER), "outbox")).toEqual([]);
    expect(await rowsIn(storeNameOf(OWNER), "rejected")).toEqual([]);
    expect(refused).toEqual([]);
  });

  test("app.offline.22: a window that never finishes loses the lock to the one that takes it, which sends the same key", async () => {
    installLocks();
    serve((n) => (n === 0 ? "hang" : "ok"));
    const a = await openWindow();
    const b = await openWindow();
    const row = await a.enqueue("멈춘 창이 보내려던 줄");

    // this window is sending, and its request is never answered
    const stuck = a.flush();
    await until(() => calls.length === 1);
    // the other finds it sending and does not
    expect(await b.flush()).toBe("elsewhere");
    expect(calls).toHaveLength(1);
    // told to take over, it sends the same write with the same key, and the first window's flush ends as the other's
    expect(await b.flush({ steal: true })).toBe("idle");
    expect(calls).toEqual([row.key, row.key]);
    expect(await stuck).toBe("elsewhere");
    expect(await rowsIn(storeNameOf(OWNER), "outbox")).toEqual([]);
    expect(await rowsIn(storeNameOf(OWNER), "rejected")).toEqual([]);
  });

  test("app.offline.22: a write the server refuses is kept as refused once, though two windows sent it", async () => {
    // no lock: both windows read the row and send it, and both are told it is refused
    serve(() => "refuse", 2);
    const a = await openWindow();
    const b = await openWindow();
    const row = await a.enqueue("서버가 받지 않는 줄");

    expect(await Promise.all([a.flush(), b.flush()])).toEqual(["idle", "idle"]);

    expect(calls).toEqual([row.key, row.key]);
    expect(await rowsIn(storeNameOf(OWNER), "rejected")).toHaveLength(1);
    expect(refused).toEqual([row.key]);
    expect(await rowsIn(storeNameOf(OWNER), "outbox")).toEqual([]);
  });

  test("app.offline.22: the window that does not send hears what the other sent: its waiting rows empty, and it is told which were applied", async () => {
    installLocks();
    serve(() => "ok");
    const a = await openWindow();
    const b = await openWindow();
    const counts: Array<number> = [];
    const heard: Array<string> = [];
    // the rows the other window's screens draw as waiting come from the store (`watched.ts`): a live query of it
    const watching = liveQuery(() => b.outbox()).subscribe({
      next: (count) => void counts.push(count),
      error: () => undefined,
    });
    const stop = b.onApplied((row) => void heard.push(row.key));
    const keys = [
      (await a.enqueue("가")).key,
      (await a.enqueue("나")).key,
      (await a.enqueue("다")).key,
    ];

    expect(await a.flush()).toBe("idle");
    await until(() => counts.at(-1) === 0 && heard.length === 3);
    expect(counts).toContain(3);
    expect(heard).toEqual(keys);
    watching.unsubscribe();
    stop();
  });
});
