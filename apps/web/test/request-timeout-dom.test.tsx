// @vitest-environment jsdom
/**
 * A request the network never answers ends (`shared/api/call.ts`): a flush that waited on one for minutes held every
 * later flush, and a read held the screen's no-connection line. The clock is the test's: the fetch here is one that is
 * never answered and, as the browser's, ends when it is aborted.
 */
import { Duration } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
// before the store: dexie reads the page's IndexedDB when it is first imported, and the support puts a fake one in the page
import { emptyDevice, rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";
import { daysGet, emotionsList, NetworkError } from "~/shared/api/index.ts";
import { REQUEST_TIMEOUT, UPLOAD_TIMEOUT, call, upload } from "~/shared/api/call.ts";
import { logoutWaiting, settleLogout, startLogout } from "~/shared/auth/device.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import { enqueue, flush } from "~/shared/outbox/outbox.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { installFetchXhr } from "./support/fetch-xhr.ts";

const today = todayOf();

/** What the fetch that is never answered was asked: the address and the key of each request, in the order sent. */
const asked: Array<{ readonly url: string; readonly key: string | null }> = [];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const { promise, reject } = Promise.withResolvers<Response>();
    asked.push({
      url: input instanceof Request ? input.url : input.toString(),
      key: new Headers(init?.headers).get("Idempotency-Key"),
    });
    // the browser ends a fetch that is aborted, at once, with the reason it was aborted for
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    return promise;
  });
  // only the clock of the timeouts: the fake IndexedDB schedules its work by `setImmediate`
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  closeDeviceStore();
  localStorage.clear();
  await emptyDevice();
});

/** The real event loop turns until `ready` (the store answers by it, not by the test's clock). */
const until = async (ready: () => boolean): Promise<void> => {
  while (!ready()) {
    const { promise, resolve } = Promise.withResolvers<void>();
    setImmediate(resolve);
    await promise;
  }
};

const hooks = { applied: () => undefined, rejected: () => undefined, stopped: () => undefined };

describe("app.offline.21: a request that is never answered", () => {
  test("app.offline.21: the flush ends as unreachable at the limit, keeps the row, and the next try sends a new request with the same key", async () => {
    openDeviceStore(SEED_OWNER);
    const row = await enqueue(SEED_OWNER, "days.line", { id: today, text: "한 줄", today });

    const first = flush(SEED_OWNER, hooks);
    await until(() => asked.length === 1);
    let ended = false;
    void first.then(() => {
      ended = true;
    });
    const requestTimeout = Duration.toMillis(REQUEST_TIMEOUT);
    await vi.advanceTimersByTimeAsync(requestTimeout - 1);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await first).toBe("unreachable");
    expect(await rowsIn(storeNameOf(SEED_OWNER), "outbox")).toHaveLength(1);

    // the second try is not the first's request: a flush that was waiting on it would still be waiting
    const second = flush(SEED_OWNER, hooks);
    await until(() => asked.length === 2);
    expect(asked[1]?.key).toBe(row.key);
    expect(asked[0]?.key).toBe(row.key);
    await vi.advanceTimersByTimeAsync(requestTimeout);
    expect(await second).toBe("unreachable");
  });

  test("app.offline.21: a read ends as a NetworkError at the limit, or at once when the caller stops it", async () => {
    const waiting = call(daysGet, { id: today });
    const caught = waiting.then(
      () => undefined,
      (error: unknown) => error,
    );
    await until(() => asked.length === 1);
    await vi.advanceTimersByTimeAsync(Duration.toMillis(REQUEST_TIMEOUT));
    expect(await caught).toBeInstanceOf(NetworkError);

    const stop = new AbortController();
    const stopped = call(daysGet, { id: today }, stop.signal).then(
      () => undefined,
      (error: unknown) => error,
    );
    await until(() => asked.length === 2);
    stop.abort();
    expect(await stopped).toBeInstanceOf(NetworkError);
  });

  test("app.offline.21: a photo's files have longer than any other request", async () => {
    const restoreXhr = installFetchXhr();
    try {
      const form = new FormData();
      form.set("image", new Blob(["image"], { type: "image/jpeg" }), "image.jpg");
      form.set("thumbnail", new Blob(["thumb"], { type: "image/jpeg" }), "thumbnail.jpg");
      const sending = upload("/v1/photos", form).then(
        () => undefined,
        (error: unknown) => error,
      );
      await until(() => asked.length === 1);
      let ended = false;
      void sending.then(() => {
        ended = true;
      });
      const requestTimeout = Duration.toMillis(REQUEST_TIMEOUT);
      await vi.advanceTimersByTimeAsync(requestTimeout);
      expect(ended).toBe(false);
      await vi.advanceTimersByTimeAsync(Duration.toMillis(UPLOAD_TIMEOUT) - requestTimeout);
      expect(await sending).toBeInstanceOf(NetworkError);
    } finally {
      restoreXhr();
    }
  });

  test("app.offline.21: a sign-out the server does not answer is still waiting after the limit and does not hold the next try", async () => {
    const requestTimeout = Duration.toMillis(REQUEST_TIMEOUT);
    const leaving = startLogout();
    await until(() => asked.length === 1);
    await vi.advanceTimersByTimeAsync(requestTimeout);
    expect(await leaving).toBe("pending");
    expect(logoutWaiting()).toBe(true);

    const again = settleLogout();
    await until(() => asked.length === 2);
    await vi.advanceTimersByTimeAsync(requestTimeout);
    expect(await again).toBe(false);
  });
});

describe("api read decoding", () => {
  test("call accepts answers whose loosened length or pattern checks exceed this build's schema, and refuses wrong shapes", async () => {
    const longName = "가".repeat(20);
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ok: true,
            data: {
              items: [
                {
                  id: "emo_01950000-0000-7000-8000-000000000001",
                  name: longName,
                  emoji: "😊",
                  order: 1,
                  hidden: false,
                  face: "emoji",
                },
              ],
            },
            meta: { requestId: "req_test" },
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );
    const decoded = await call(emotionsList, {});
    expect(decoded.items).toHaveLength(1);
    expect(decoded.items[0]?.name).toBe(longName);

    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ok: true,
            data: { items: [{ id: "emo_01950000-0000-7000-8000-000000000001" }] },
            meta: { requestId: "req_test" },
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );
    await expect(call(emotionsList, {})).rejects.toThrow("is not what the contract says");
  });
});
