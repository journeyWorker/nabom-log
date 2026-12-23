// @vitest-environment jsdom
/**
 * The window that is not sending looks again every few seconds, and takes the lock from a sender that has not finished
 * in 30 seconds (`shared/sync/sync.tsx`): a tab the browser froze holds it for ever. An unreachable server is tried
 * again at 1s, 2s, 4s … and no later than 30s apart. The clock is the test's; the store and the lock are real (fake) ones.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
// before the store: dexie reads the page's IndexedDB when it is first imported, and the support puts a fake one in the page
import { emptyDevice, rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import { viewerQuery } from "~/shared/auth/index.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import { enqueue } from "~/shared/outbox/outbox.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { SyncProvider } from "~/shared/sync/index.ts";
import { holdLock, installLocks, removeLocks } from "./support/locks.ts";

const today = todayOf();

/** The keys of the requests the server was sent, and how each is answered. */
const sent: Array<string | null> = [];
let answer: "ok" | "unreachable" = "ok";

beforeEach(() => {
  sent.length = 0;
  answer = "ok";
  vi.stubGlobal("fetch", async (_: RequestInfo | URL, init?: RequestInit) => {
    sent.push(new Headers(init?.headers).get("Idempotency-Key"));
    if (answer === "unreachable") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ ok: true, data: null, meta: { requestId: "req_ok" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  installLocks();
  // only the clocks the sync reads: the fake IndexedDB schedules its work by `setImmediate`
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  removeLocks();
  closeDeviceStore();
  await emptyDevice();
});

/** The real event loop turns until `ready` (the store answers by it, not by the test's clock). */
const until = async (ready: () => boolean | Promise<boolean>): Promise<void> => {
  while (!(await ready())) {
    const { promise, resolve } = Promise.withResolvers<void>();
    setImmediate(resolve);
    await promise;
  }
};

/** The shell's sync, for the person the server says is signed in, with one write waiting on the device. */
const openWindow = async (): Promise<string> => {
  openDeviceStore(SEED_OWNER);
  const row = await enqueue(SEED_OWNER, "days.line", { id: today, text: "기다리는 줄", today });
  const client = new QueryClient();
  client.setQueryData(viewerQuery.queryKey, { id: SEED_OWNER, name: "사용자", operator: false });
  render(
    <QueryClientProvider client={client}>
      <SyncProvider onChange={async () => {}} onWrite={async () => {}}>
        {null}
      </SyncProvider>
    </QueryClientProvider>,
  );
  return row.key;
};

describe("app.offline.23: the window that is not sending", () => {
  test("app.offline.23: looks again every 2 seconds, sends nothing for 30 seconds, then takes the lock from a sender that never finishes", async () => {
    const frozen = await holdLock(`nabom-send:${SEED_OWNER}`);
    const key = await openWindow();

    // 28 seconds: every look finds the other window sending, and nothing goes to the server
    for (let each = 0; each < 14; each += 1) await vi.advanceTimersByTimeAsync(2000);
    expect(sent).toEqual([]);
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toHaveLength(1);

    // past 30 seconds of finding it sending, this window sends in its place, with the key the write was given
    for (let each = 0; each < 3; each += 1) await vi.advanceTimersByTimeAsync(2000);
    await until(async () => (await rowsIn(storeNameOf(SEED_OWNER), "outbox")).length === 0);
    expect(sent).toEqual([key]);
    frozen.release();
  });

  test("app.offline.23: a sender that lets go in time is not stolen from: the next look sends", async () => {
    const other = await holdLock(`nabom-send:${SEED_OWNER}`);
    const key = await openWindow();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent).toEqual([]);

    other.release();
    await vi.advanceTimersByTimeAsync(2000);
    await until(async () => (await rowsIn(storeNameOf(SEED_OWNER), "outbox")).length === 0);
    expect(sent).toEqual([key]);
  });
});

describe("app.offline.23: a server that cannot be reached", () => {
  test("app.offline.23: is tried again after 1s, 2s, 4s and so on, and never more than 30s apart", async () => {
    answer = "unreachable";
    await openWindow();
    await until(() => sent.length === 1);

    // the waits between the tries double from 1s to 30s and stay there
    const waits = [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000];
    for (const wait of waits) {
      const before = sent.length;
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(sent).toHaveLength(before);
      await vi.advanceTimersByTimeAsync(1);
      await until(() => sent.length === before + 1);
    }
  });
});
