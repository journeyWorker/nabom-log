import { Duration } from "effect";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

/** What the old database's move and the mark of who the device is for do, as the test says. */
const device = vi.hoisted(() => ({
  move: (): Promise<"done" | "held"> => Promise.resolve("done"),
  signal: undefined as AbortSignal | undefined,
  opened: [] as Array<string>,
}));
vi.mock("~/shared/outbox/index.ts", () => ({
  moveLegacyStore: (signal: AbortSignal) => {
    device.signal = signal;
    return device.move();
  },
  openDeviceStore: (owner: string) => {
    device.opened.push(owner);
  },
}));
vi.mock("~/shared/auth/index.ts", () => ({
  lastViewer: () => ({ id: "usr_seed001", name: "사용자", operator: false }),
}));

import { LEGACY_WAIT, openDevice } from "~/app/open-device.ts";

afterEach(() => {
  vi.useRealTimers();
  device.opened.length = 0;
  device.signal = undefined;
});

describe("app.logout.10: the store is opened whatever the old database does", () => {
  test("app.logout.10: a move that does not answer is let go after the wait, and the last person's store is opened then", async () => {
    vi.useFakeTimers();
    device.move = () => new Promise<never>(() => {});
    const opening = openDevice();
    await vi.advanceTimersByTimeAsync(Duration.toMillis(LEGACY_WAIT) - 1);
    expect(device.opened).toEqual([]);
    expect(device.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await opening).toBe("held");
    expect(device.opened).toEqual(["usr_seed001"]);
    // what the move does from here is told it is not wanted
    expect(device.signal?.aborted).toBe(true);
  });

  test("app.logout.10: a move that answers is not let go, and one that fails opens the store at once", async () => {
    vi.useFakeTimers();
    device.move = () => Promise.resolve("done");
    expect(await openDevice()).toBe("ready");
    expect(device.signal?.aborted).toBe(false);
    expect(device.opened).toEqual(["usr_seed001"]);

    device.move = () => Promise.reject(new Error("the storage is refused"));
    expect(await openDevice()).toBe("ready");
    expect(device.opened).toEqual(["usr_seed001", "usr_seed001"]);

    device.move = () => Promise.resolve("held");
    expect(await openDevice()).toBe("held");
  });
});
