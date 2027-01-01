import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { Duration } from "effect";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { ApiError, NetworkError } from "~/shared/api/index.ts";
import { FIRST_REREAD, LONGEST_REREAD, rereadFailed } from "~/shared/sync/reread.ts";

/** A client as the app's: a read is tried whatever the browser says, and one that could not be reached is not tried again by itself. */
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, networkMode: "always", gcTime: Infinity } },
});

let online = true;
let tries = 0;
/** How many tries end as an unreachable server before one is answered. */
let unreachable = 0;
/** The way the screen that has the read open lets go of it. */
let leave: (() => void) | undefined;

/** A screen that has the read open. */
const open = (queryFn: () => Promise<string>): void => {
  leave = new QueryObserver(client, { queryKey: ["month"], queryFn }).subscribe(() => undefined);
};

beforeEach(() => {
  vi.useFakeTimers();
  online = true;
  tries = 0;
  unreachable = 0;
});

afterEach(() => {
  leave?.();
  leave = undefined;
  client.clear();
  vi.useRealTimers();
});

const reachable = async (): Promise<string> => {
  tries += 1;
  if (tries <= unreachable) throw new NetworkError();
  return "답";
};

describe("app.offline.24: reads that failed for want of a connection are read again", () => {
  test("app.offline.24: now, then after 2s, 4s and so on while they still fail, and no more when one is answered", async () => {
    unreachable = 3;
    open(reachable);
    await vi.advanceTimersByTimeAsync(0);
    expect(tries).toBe(1);
    expect(client.getQueryState(["month"])?.status).toBe("error");

    const rereading = rereadFailed(client, () => online);
    rereading.now();
    await vi.advanceTimersByTimeAsync(0);
    expect(tries).toBe(2);

    // 2s later, then 4s later: the third try is answered
    const firstReread = Duration.toMillis(FIRST_REREAD);
    await vi.advanceTimersByTimeAsync(firstReread - 1);
    expect(tries).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(tries).toBe(3);
    await vi.advanceTimersByTimeAsync(2 * firstReread - 1);
    expect(tries).toBe(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(tries).toBe(4);
    expect(client.getQueryState(["month"])?.status).toBe("success");

    // nothing is asked after that
    await vi.advanceTimersByTimeAsync(10 * Duration.toMillis(LONGEST_REREAD));
    expect(tries).toBe(4);
    rereading.stop();
  });

  test("app.offline.24: the waits double up to 30 seconds and stay there", async () => {
    unreachable = Number.POSITIVE_INFINITY;
    open(reachable);
    await vi.advanceTimersByTimeAsync(0);
    const rereading = rereadFailed(client, () => online);
    rereading.now();
    await vi.advanceTimersByTimeAsync(0);

    for (const wait of [2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000]) {
      const before = tries;
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(tries).toBe(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(tries).toBe(before + 1);
    }
    rereading.stop();
  });

  test("app.offline.24: it goes on only while the device is online and until it is stopped, and a refusal of the server is not read again", async () => {
    unreachable = Number.POSITIVE_INFINITY;
    open(reachable);
    await vi.advanceTimersByTimeAsync(0);
    const rereading = rereadFailed(client, () => online);
    rereading.now();
    await vi.advanceTimersByTimeAsync(0);
    expect(tries).toBe(2);

    // the connection goes while a try is waited for: nothing is asked, and the next `now` starts the waits again
    const longestReread = Duration.toMillis(LONGEST_REREAD);
    online = false;
    await vi.advanceTimersByTimeAsync(Duration.toMillis(FIRST_REREAD));
    expect(tries).toBe(2);
    online = true;
    rereading.now();
    await vi.advanceTimersByTimeAsync(0);
    expect(tries).toBe(3);

    rereading.stop();
    await vi.advanceTimersByTimeAsync(10 * longestReread);
    expect(tries).toBe(3);

    // a read the server answered with a refusal is not one that failed for want of a connection
    client.clear();
    tries = 0;
    open(async () => {
      tries += 1;
      throw new ApiError(
        { code: "NOT_FOUND", message: "m", hint: "h", retryable: false },
        404,
        "req_1",
      );
    });
    await vi.advanceTimersByTimeAsync(0);
    const again = rereadFailed(client, () => online);
    again.now();
    await vi.advanceTimersByTimeAsync(10 * longestReread);
    expect(tries).toBe(1);
    again.stop();
  });
});
