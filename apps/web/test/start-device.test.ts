import { Duration } from "effect";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

/** What `openDevice` and `restoreQueryCache` do, as the test says: they are the two things the first screen waits on. */
const device = vi.hoisted(() => ({
  open: (): Promise<"ready" | "held"> => Promise.resolve("ready"),
  restore: (): Promise<void> => Promise.resolve(),
}));
vi.mock("~/app/open-device.ts", () => ({ openDevice: () => device.open() }));
vi.mock("~/app/query-client.ts", () => ({ restoreQueryCache: () => device.restore() }));

import { startDevice, STORE_WAIT } from "~/app/start-device.ts";

afterEach(() => {
  vi.useRealTimers();
});

describe("app.logout.09: the first screen does not wait on the device's store for ever", () => {
  test("app.logout.09: a store that never answers is left behind after the wait, and one that fails is not a reason to wait", async () => {
    vi.useFakeTimers();
    // the store never answers: the first screen is let go after the wait, and says the store is held
    device.open = () => new Promise<never>(() => {});
    const waiting = startDevice();
    let settled = false;
    void waiting.then(() => {
      settled = true;
    });
    const storeWait = Duration.toMillis(STORE_WAIT);
    await vi.advanceTimersByTimeAsync(storeWait - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await waiting).toBe("held");

    // the read of the last reads never answers either
    device.open = () => Promise.resolve("ready");
    device.restore = () => new Promise<never>(() => {});
    const second = startDevice();
    await vi.advanceTimersByTimeAsync(storeWait);
    expect(await second).toBe("held");

    // a store that refuses (a browser that does not let the page keep data) ends the wait at once, as a device with nothing in it
    device.restore = () => Promise.reject(new Error("the storage is refused"));
    expect(await startDevice()).toBe("ready");

    // a store that answers, with the old database left alone because another tab holds it, says so
    device.restore = () => Promise.resolve();
    device.open = () => Promise.resolve("held");
    expect(await startDevice()).toBe("held");
  });
});
