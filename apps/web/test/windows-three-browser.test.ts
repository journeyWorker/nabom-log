/**
 * Three windows of one device in a real browser (`support/windows-lab.ts`): two tabs of the browser's window and a window
 * of its own, which is the installed app beside the two tabs a person left open. They share one IndexedDB and one set of
 * locks. The app's own modules run in each (`support/window-probe.ts`); the server is a fake one that records what it is
 * sent. What a window can do to the others is what is asked here: a window that asks for a new version of the store, one
 * that the browser stopped, one that does not answer, one that signs out. Nothing waits for a time to pass: a test goes
 * on when the page has answered, and the limits are the app's own (a write that is not kept in 5 seconds says so).
 */
import { afterEach, describe, expect, test } from "vite-plus/test";
import type { Tab } from "./support/browser.ts";
import { COUNT_STARTED, openLab, type Lab } from "./support/windows-lab.ts";

interface Timed {
  readonly ms: number;
  readonly outcome: string;
}
interface Put extends Timed {
  readonly key?: string;
}
interface Written {
  readonly keys: ReadonlyArray<string>;
}
interface Device {
  readonly databases: ReadonlyArray<string>;
  readonly rows: number | undefined;
}
interface Flushed {
  readonly reason: string;
  readonly ms: number;
}
interface Locks {
  readonly held: ReadonlyArray<{ readonly name: string }>;
}

const STORE = "nabom:usr_g1";
const LOCK = "nabom-send:usr_g1";

/** A window that has the store open and has read it, as the first screen of the app does. */
const connected = async (tab: Tab): Promise<Tab> => {
  expect((await tab.evaluate<Timed>("probe.connect()")).outcome).toBe("ok");
  return tab;
};

let lab: Lab | undefined;
afterEach(async () => {
  await lab?.quit();
  lab = undefined;
});

/** Two tabs of the browser's window and a window of its own (the installed app): the tab opened last is the one in front of the first. */
const threeWindows = async (
  before?: string,
): Promise<{ readonly lab: Lab; readonly first: Tab; readonly second: Tab; readonly app: Tab }> => {
  lab = await openLab();
  const first = await lab.windowOf(before === undefined ? {} : { before });
  const second = await lab.windowOf();
  const app = await lab.windowOf({ window: true });
  for (const each of [first, second, app]) await connected(each);
  return { lab, first, second, app };
};

describe("app.offline.27: a window of the device that does not answer", () => {
  test("app.offline.27: a window the browser froze holds nothing of the store, so another window changing the store goes through and the writes of the others are kept", async () => {
    const { first, second, app } = await threeWindows();
    await first.evaluate("probe.screen()");
    await first.freeze();

    // another window asks for a new version of the store: the frozen window cannot answer, so it must hold no connection
    expect(await second.evaluate<string>("probe.upgrade(15000)")).toBe("upgraded");
    const kept = await app.evaluate<Put>("probe.put('app', 5000)");
    expect(kept.outcome).toBe("ok");
    expect((await second.evaluate<Put>("probe.put('second', 5000)")).outcome).toBe("ok");

    // the browser wakes it and the person brings it to the front: it takes the store again by itself and draws what the others wrote meanwhile
    await first.thaw();
    await first.show();
    expect(await first.evaluate<string>("probe.becomes('visible')")).toBe("visible");
    expect((await first.evaluate<Timed>("probe.read(5000)")).outcome).toBe("ok");
    expect(await first.evaluate<string>("probe.bandSays('waiting 2 refused 0 photos 0')")).toBe(
      "waiting 2 refused 0 photos 0",
    );
  }, 60_000);
});

describe("app.offline.28: a window behind another tab", () => {
  test("app.offline.28: a window that is behind another tab reads nothing when the others write, and draws what they wrote when it is in front again", async () => {
    const { first, app } = await threeWindows(COUNT_STARTED);
    await first.evaluate("probe.screen()");
    // the second tab is in front of the first
    expect(await first.evaluate<string>("probe.becomes('hidden')")).toBe("hidden");

    const before = await first.evaluate<number>("probe.started()");
    await app.evaluate<Written>("probe.write('while hidden', 10)");
    // the window answers a read of its own after the others' writes were told to it: the only read it started is that one
    expect((await first.evaluate<Timed>("probe.read(5000)")).outcome).toBe("ok");
    expect((await first.evaluate<number>("probe.started()")) - before).toBe(1);

    await first.show();
    expect(await first.evaluate<string>("probe.becomes('visible')")).toBe("visible");
    expect(await first.evaluate<string>("probe.bandSays('waiting 10 refused 0 photos 0')")).toBe(
      "waiting 10 refused 0 photos 0",
    );

    // in front it listens again: a write of the others is drawn without anything asking
    await app.evaluate<Written>("probe.write('in front', 1)");
    expect(await first.evaluate<string>("probe.bandSays('waiting 11 refused 0 photos 0')")).toBe(
      "waiting 11 refused 0 photos 0",
    );
  }, 60_000);
});

describe("app.offline.29: the window that sends and cannot read the store", () => {
  test("app.offline.29: the window that sends and cannot read the store lets go of the lock, and the writes go when the other window answers", async () => {
    const { lab: device, first, second, app } = await threeWindows();
    const { keys } = await app.evaluate<Written>("probe.write('waiting', 3)");

    // a window that cannot answer holds the store, and a third asks for a new version: nothing opens the store until it lets go
    await first.evaluate("probe.rawHold()");
    expect(await second.evaluate<string>("probe.upgrade(15000)")).toBe("blocked");

    const stuck = await app.evaluate<Flushed>("probe.flushed(false, 20000)");
    expect(stuck.reason).toBe("unreadable");
    expect(stuck.ms).toBeLessThan(15_000);
    // it let go: a window that can read takes the lock, it is not left held by the one that cannot
    const locks = await second.evaluate<Locks>("navigator.locks.query()");
    expect(locks.held.map((each) => each.name)).not.toContain(LOCK);

    await first.evaluate("probe.release()");
    expect((await second.evaluate<Flushed>("probe.flushed(false, 20000)")).reason).toBe("idle");
    expect(device.received.toSorted()).toEqual(keys.toSorted());
    expect(await second.evaluate("probe.counts()")).toEqual({ outbox: 0, rejected: 0 });
  }, 90_000);
});

describe("app.offline.30: a window of another build", () => {
  test("app.offline.30: a window of another build asking for a new version, or finding the shape short, does not stop the windows that answer", async () => {
    const { first, second, app } = await threeWindows();

    expect((await second.evaluate<Timed>("probe.upgradeSchema()")).outcome).toBe("ok");
    expect((await app.evaluate<Put>("probe.put('after the upgrade', 5000)")).outcome).toBe("ok");
    expect((await first.evaluate<Timed>("probe.read(5000)")).outcome).toBe("ok");

    expect((await second.evaluate<Timed>("probe.patchSchema()")).outcome).toBe("ok");
    expect((await app.evaluate<Put>("probe.put('after the patch', 5000)")).outcome).toBe("ok");
    expect((await first.evaluate<Timed>("probe.read(5000)")).outcome).toBe("ok");
    expect(await first.evaluate("probe.counts()")).toEqual({ outbox: 2, rejected: 0 });
  }, 60_000);
});

describe("app.logout.11: signing out while another window of the device does not answer", () => {
  test("app.logout.11: it ends, and nothing of the person is left to read on the device, whether the other window ignores the store being deleted or the browser froze it", async () => {
    const { first, second, app } = await threeWindows();
    await app.evaluate<Written>("probe.write('mine', 3)");

    // a window that does not answer: its connection stays, and the deletion waits for it
    await first.evaluate("probe.rawHold()");
    const out = await second.evaluate<Timed>("probe.logout(20000)");
    expect(out.outcome).toBe("ok");
    expect(out.ms).toBeLessThan(15_000);
    expect((await first.evaluate<Device>("probe.device()")).rows).toBe(0);

    // the window lets go: the deletion that waited is done
    await first.evaluate("probe.release()");
    await expect
      .poll(async () => (await app.evaluate<Device>("probe.device()")).databases, {
        timeout: 20_000,
      })
      .not.toContain(STORE);
  }, 90_000);

  test("app.logout.11: a window the browser froze does not hold the deletion: the store is gone when the sign-out ends, and the window, woken, does not make it again", async () => {
    const { first, second, app } = await threeWindows();
    await app.evaluate<Written>("probe.write('mine', 3)");
    await first.freeze();

    const out = await second.evaluate<Timed>("probe.logout(20000)");
    expect(out.outcome).toBe("ok");
    expect((await app.evaluate<Device>("probe.device()")).databases).not.toContain(STORE);

    // it wakes in front of the person, who asks it for something: it had no connection to hear the deletion, and finds the store gone
    await first.thaw();
    await first.show();
    expect(await first.evaluate<string>("probe.becomes('visible')")).toBe("visible");
    expect((await first.evaluate<Timed>("probe.read(5000)")).outcome).not.toBe("ok");
    expect(await first.evaluate("probe.state()")).toEqual({ kept: false, connected: false });
    expect((await app.evaluate<Device>("probe.device()")).databases).not.toContain(STORE);
  }, 60_000);
});

describe("app.logout.12: another window of the device is told", () => {
  test("app.logout.12: the other windows that answer are told the store is gone: a write there says the person is not here, it is not told as a full device", async () => {
    const { first, second, app } = await threeWindows();
    expect((await second.evaluate<Timed>("probe.logout(20000)")).outcome).toBe("ok");

    expect(await app.evaluate("probe.state()")).toEqual({ kept: false, connected: false });
    expect((await app.evaluate<Put>("probe.put('too late', 5000)")).outcome).toBe("StoreClosed");
    expect((await first.evaluate<Put>("probe.put('too late', 5000)")).outcome).toBe("StoreClosed");
  }, 60_000);
});

describe("app.offline.31: three windows write at the same time", () => {
  test("app.offline.31: with an old tab holding the old database, the two tabs and the window write at once, one of them sends, and the server has every write once", async () => {
    lab = await openLab();
    const old = await lab.windowOf();
    await old.evaluate("probe.hold()");
    const first = await lab.windowOf();
    const second = await lab.windowOf();
    const app = await lab.windowOf({ window: true });
    const windows = [first, second, app];
    for (const each of windows) {
      const opened = await each.evaluate<{ result: string; open: boolean }>("probe.open()");
      expect(opened).toEqual({ result: "held", open: true });
    }

    // what each is writing is kept, though the three write together
    const wrote = await Promise.all(
      windows.map((each, at) => each.evaluate<Written>(`probe.write('window ${at}', 12)`)),
    );
    const written = wrote.flatMap((each) => each.keys);
    expect(written).toHaveLength(36);

    // the window in front sends (its first request is at the server); the others find the lock taken and hear what it sent
    const firstRequest = lab.holdNextRequest();
    const sending = app.evaluate<string>("probe.flush(false)");
    for (const each of [first, second]) await each.evaluate("probe.watch(36)");
    await firstRequest.arrived;
    for (const each of [first, second])
      expect(await each.evaluate<string>("probe.flush(false)")).toBe("elsewhere");
    firstRequest.release();
    expect(await sending).toBe("idle");

    for (const each of [first, second]) {
      const told = await each.evaluate<{ counts: Array<number>; heard: Array<string> }>(
        "probe.watched()",
      );
      expect(told.counts.at(-1)).toBe(0);
      expect(told.heard.toSorted()).toEqual(written.toSorted());
    }
    expect(lab.received.toSorted()).toEqual(written.toSorted());
    for (const each of windows)
      expect(await each.evaluate("probe.counts()")).toEqual({ outbox: 0, rejected: 0 });
  }, 90_000);
});
