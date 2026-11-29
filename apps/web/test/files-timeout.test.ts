/**
 * A file that is sent or received ends (the architecture audit's arch-16): a transfer that no answer comes to is a
 * `NetworkError` after a time that grows with the size of what goes over it, and a transfer the person stops stays the
 * stop they asked for. The clock is a fake one and the network is a `fetch` that says nothing.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { NetworkError } from "~/shared/api/errors.ts";
import { download, uploadJson } from "~/shared/api/files.ts";

const silent = (_: unknown, init?: RequestInit): Promise<Response> => {
  const { promise, reject } = Promise.withResolvers<Response>();
  // as a real `fetch`: a signal that has already ended ends the request at once
  if (init?.signal?.aborted === true) reject(init.signal.reason);
  init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  return promise;
};

/** An answer whose headers came and whose body never ends: the line went quiet in the middle of a file. */
const stalledBody = (bytes: number) => (_: unknown, init?: RequestInit) => {
  const { promise, reject } = Promise.withResolvers<Blob>();
  init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: new Headers({ "content-length": String(bytes) }),
    blob: () => promise,
  } as unknown as Response);
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const outcome = (run: Promise<unknown>) =>
  run.then(
    () => "ok",
    (error: unknown) => error,
  );

describe("app.offline.44: a file transfer ends", () => {
  test("app.offline.44: a download that no answer comes to is a NetworkError after the wait for the headers", async () => {
    vi.stubGlobal("fetch", silent);
    const done = outcome(download("/v1/photos/pho_1/image"));
    await vi.advanceTimersByTimeAsync(29_000);
    let ended = false;
    void done.then(() => void (ended = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await done).toBeInstanceOf(NetworkError);
  });

  test("app.offline.44: a body that stops partway is waited for in proportion to its size: 1 KB for 30 seconds, 5 MB for more than two minutes", async () => {
    vi.stubGlobal("fetch", stalledBody(1000));
    const small = outcome(download("/v1/exports/exp_1/bundle"));
    await vi.advanceTimersByTimeAsync(31_000);
    expect(await small).toBeInstanceOf(NetworkError);

    vi.stubGlobal("fetch", stalledBody(5 * 1024 * 1024));
    const large = outcome(download("/v1/exports/exp_1/photos"));
    let ended = false;
    void large.then(() => void (ended = true));
    await vi.advanceTimersByTimeAsync(31_000);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await large).toBeInstanceOf(NetworkError);
  });

  test("app.offline.44: a download the person stops is the stop they asked for, not a lost connection", async () => {
    vi.stubGlobal("fetch", silent);
    const stop = new AbortController();
    const done = outcome(download("/v1/photos/pho_1/image", stop.signal));
    stop.abort(new DOMException("stopped", "AbortError"));
    const error = await done;
    expect(error).not.toBeInstanceOf(NetworkError);
    expect(error).toBeInstanceOf(DOMException);
  });

  test("app.offline.44: a text sent as the body that no answer comes to is a NetworkError too", async () => {
    vi.stubGlobal("fetch", silent);
    const done = outcome(uploadJson("/v1/imports?id=imp_1", "{}"));
    await vi.advanceTimersByTimeAsync(31_000);
    expect(await done).toBeInstanceOf(NetworkError);
  });
});
