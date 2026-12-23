// @vitest-environment jsdom
/**
 * Two windows of one device: a window that closed on a photo it was reading or making small leaves its place to one that
 * is still open, which looks again as it comes to the front, and takes nothing of a window that goes on.
 */
import { act } from "@testing-library/react";
import { beforeEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import type * as TelemetryModule from "~/shared/telemetry/index.ts";
import { useApp, waitFor } from "./support/dom.tsx";
import { rowsInTable, SEED_OWNER } from "./support/device-store.ts";
import { stripGone } from "./support/photo-pick.ts";
import { holdLock, installLocks, removeLocks } from "./support/locks.ts";
import {
  made,
  onServer,
  openDiary,
  openStoreOfApp,
  pick,
  press,
  reducingOn,
  startDiary,
  strip,
  tagOfId,
  takeUploads,
  textOf,
  tiles,
  PICK_WAIT,
  watchResume,
} from "./support/photo-order.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));
const told = vi.hoisted(() => ({ photo: vi.fn() }));
vi.mock("~/shared/telemetry/index.ts", async (original) => ({
  ...(await original<typeof TelemetryModule>()),
  reportPhotoFailure: told.photo,
  reportDeviceWriteFailure: vi.fn(),
}));

useApp();

const reducing = reducingOn(reduce.next);

beforeEach(() => {
  reduce.next.mockReset();
  told.photo.mockReset();
  tagOfId.clear();
  reducing();
});

/* ids in the order the rows of the store are taken in; a pick's id stands between the first ones and `LAST` */
const FIRST = "pho_00000000-0000-7000-8000-000000000001";
const SECOND = "pho_00000000-0000-7000-8000-000000000002";
const THIRD = "pho_00000000-0000-7000-8000-000000000003";
const LAST = "pho_ffffffff-ffff-7fff-bfff-ffffffffffff";

const addPlace = async (
  id: string,
  more: { readonly original?: boolean; readonly failed?: "format" } = {},
) => {
  const store = await openStoreOfApp();
  await store?.photoSlots.add({
    id,
    day: todayOf(),
    order: Date.now(),
    original: false,
    ...more,
  });
};

const keepOriginal = async (id: string, tag: string) => {
  const store = await openStoreOfApp();
  const day = todayOf();
  const data = new TextEncoder().encode(tag).buffer as ArrayBuffer;
  await store?.photoIntake.add({
    id,
    input: { id, day, today: day },
    file: { data, type: "image/jpeg" },
  });
};

/** This window goes behind another and stays there, until `comeToFront`. */
const goBehind = (): void => {
  onTestFinished(() => void Reflect.deleteProperty(document, "visibilityState"));
  act(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

/** This window goes behind another and comes to the front again. */
const comeToFront = (): void => {
  act(() => {
    for (const state of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
      document.dispatchEvent(new Event("visibilitychange"));
    }
    Reflect.deleteProperty(document, "visibilityState");
  });
};

/** How many notices that say `text` have been shown from now on, gone or not. */
const noticesOf = (text: string) => {
  const seen = new Set<Element>();
  const note = () => {
    for (const each of document.querySelectorAll("[data-toast-region] li"))
      if (each.textContent?.includes(text) === true) seen.add(each);
  };
  const watch = new MutationObserver(note);
  watch.observe(document.body, { childList: true, subtree: true });
  onTestFinished(() => watch.disconnect());
  return () => seen.size;
};

/** What the reducer is asked for, in turn; the photo tagged `a` waits for `release`. */
const slowFirst = () => {
  const asked: string[] = [];
  const { promise, resolve: release } = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    const tag = await textOf(photo);
    asked.push(tag);
    if (tag === "a") await promise;
    return made(photo);
  });
  return { asked, release };
};

/** The writes of `table` the device does not take, as a full one. */
const refuse = (way: "add" | "put", table: string) => {
  const real = IDBObjectStore.prototype[way];
  const spy = vi.spyOn(IDBObjectStore.prototype, way).mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === table) throw new DOMException("the storage is full", "QuotaExceededError");
    return real.apply(this, asked);
  });
  onTestFinished(() => spy.mockRestore());
  return spy;
};

test("record.photo.26: places another window closed on while reading are called unread once its locks go, when this one came to the front before that, and once", async () => {
  await startDiary();
  installLocks();
  try {
    let resumed = watchResume();
    await openDiary();
    await resumed();
    const notices = noticesOf(m.record_photo_reduce_failed({ count: 2 }));
    // the window being used picks, and is closed: this one is in front before the browser has let its locks go
    const others = [
      await holdLock(`nabom-photo-row:${FIRST}`),
      await holdLock(`nabom-photo-row:${SECOND}`),
    ];
    await addPlace(FIRST);
    await addPlace(SECOND);
    resumed = watchResume();
    comeToFront();
    await resumed();
    await waitFor(() => expect(tiles()).toEqual(["turning", "turning"]), PICK_WAIT);
    expect(told.photo).not.toHaveBeenCalled();
    // nothing brings it to the front again
    await act(async () => {
      for (const other of others) other.release();
    });
    await waitFor(() => expect(tiles()).toEqual(["failed", "failed"]), PICK_WAIT);
    await waitFor(() => expect(notices()).toBe(1), PICK_WAIT);
    resumed = watchResume();
    comeToFront();
    await resumed();
    expect(notices()).toBe(1);
    expect(told.photo).toHaveBeenCalledTimes(2);
  } finally {
    removeLocks();
  }
});

test("record.photo.26: a place a window beside this one closed on is called unread, with this one never brought to the front", async () => {
  installLocks();
  try {
    await startDiary();
    const notices = noticesOf(m.record_photo_reduce_failed({ count: 1 }));
    const other = await holdLock(`nabom-photo-row:${FIRST}`);
    await addPlace(FIRST);
    await waitFor(() => expect(tiles()).toEqual(["turning"]), PICK_WAIT);
    expect(told.photo).not.toHaveBeenCalled();
    await act(async () => other.release());
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
    await waitFor(() => expect(notices()).toBe(1), PICK_WAIT);
    expect(told.photo).toHaveBeenCalledTimes(1);
  } finally {
    removeLocks();
  }
});

test("record.photo.26: a window behind another when the lock goes says nothing until it comes to the front", async () => {
  installLocks();
  try {
    await startDiary();
    const notices = noticesOf(m.record_photo_reduce_failed({ count: 1 }));
    const other = await holdLock(`nabom-photo-row:${FIRST}`);
    const resumed = watchResume();
    await addPlace(FIRST);
    await resumed();
    goBehind();
    await act(async () => other.release());
    // the store has had far more turns than a judging takes: one begun by the lock going would have marked the place
    for (let turn = 0; turn < 20; turn += 1) await rowsInTable("photoSlots");
    expect(told.photo).not.toHaveBeenCalled();
    comeToFront();
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
    await waitFor(() => expect(notices()).toBe(1), PICK_WAIT);
  } finally {
    removeLocks();
  }
});

test("record.photo.27: a place another window marked and then makes again is looked at anew, and made once that window closes", async () => {
  installLocks();
  try {
    await startDiary();
    takeUploads();
    let other = await holdLock(`nabom-photo-row:${FIRST}`);
    let resumed = watchResume();
    await keepOriginal(FIRST, "x");
    await addPlace(FIRST, { original: true });
    await resumed();
    const store = await openStoreOfApp();
    const slot = await store?.photoSlots.get(FIRST);
    if (slot === undefined) throw new Error("the place was not kept");
    // the other window could not make it small, and is done with it for now
    await store?.photoSlots.put({ ...slot, failed: "other" });
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
    resumed = watchResume();
    await act(async () => other.release());
    await resumed();
    // its person tries again there, and it is closed on the way
    other = await holdLock(`nabom-photo-row:${FIRST}`);
    await store?.photoSlots.put(slot);
    await waitFor(() => expect(tiles()).toEqual(["turning"]), PICK_WAIT);
    await act(async () => other.release());
    await waitFor(() => expect(onServer()).toEqual(["x"]), PICK_WAIT);
  } finally {
    removeLocks();
  }
});

test("record.photo.27: an original another window closed on while making it small is made once its lock goes", async () => {
  await startDiary();
  takeUploads();
  await addPlace(FIRST, { original: true });
  await keepOriginal(FIRST, "x");
  installLocks();
  try {
    const other = await holdLock(`nabom-photo-row:${FIRST}`);
    const resumed = watchResume();
    await openDiary();
    await resumed();
    expect(reduce.next).not.toHaveBeenCalled();
    expect(tiles()).toEqual(["turning"]);
    await act(async () => other.release());
    await waitFor(() => expect(onServer()).toEqual(["x"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["x"]), PICK_WAIT);
    expect(reduce.next).toHaveBeenCalledTimes(1);
  } finally {
    removeLocks();
  }
});

test("record.photo.26: a place with nothing to judge takes no lock, so another window is not turned away from its original", async () => {
  await startDiary();
  await addPlace(FIRST, { original: true });
  await keepOriginal(FIRST, "x");
  await addPlace(SECOND, { failed: "format" });
  await addPlace(THIRD);
  installLocks();
  // another window is making photos small: this one only judges the places
  await holdLock(`nabom-photos:${SEED_OWNER}`);
  const asked = vi.spyOn(navigator.locks, "request");
  try {
    await openDiary();
    // the last of the three is judged, so the two before it have been passed
    await waitFor(() => expect(tiles()).toEqual(["turning", "failed", "failed"]), PICK_WAIT);
    const names = asked.mock.calls.map(([name]) => name);
    expect(names).toContain(`nabom-photo-row:${THIRD}`);
    expect(names).not.toContain(`nabom-photo-row:${FIRST}`);
    expect(names).not.toContain(`nabom-photo-row:${SECOND}`);
  } finally {
    asked.mockRestore();
    removeLocks();
  }
});

test("record.photo.27: without Web Locks, coming to the front takes nothing up, so a pick still being made small is not made twice", async () => {
  const { asked, release } = slowFirst();
  await startDiary();
  takeUploads();
  pick("a");
  await waitFor(() => expect(asked).toEqual(["a"]), PICK_WAIT);
  // an original nobody holds, taken after the pick's
  await keepOriginal(LAST, "z");
  comeToFront();
  release();
  // a resume would have asked for `z` long before `a` is on the server
  await waitFor(() => expect(onServer()).toEqual(["a"]), PICK_WAIT);
  expect(asked).toEqual(["a"]);
});

test("record.photo.27: a photo this window said did not get on, with no mark of it on the device, is not tried again as it comes to the front", async () => {
  installLocks();
  onTestFinished(removeLocks);
  const { asked, release } = slowFirst();
  await startDiary();
  takeUploads();
  pick("a");
  await waitFor(() => expect(asked).toEqual(["a"]), PICK_WAIT);
  // the storage is full: neither the made photo nor the mark of its failure is kept
  const photos = refuse("add", "photos");
  const places = refuse("put", "photoSlots");
  release();
  await strip(1);
  photos.mockRestore();
  places.mockRestore();
  await keepOriginal(LAST, "z");
  comeToFront();
  await waitFor(() => expect(onServer()).toEqual(["z"]), PICK_WAIT);
  expect(asked).toEqual(["a", "z"]);
  expect(tiles()).toContain("failed");
});

test("record.photo.26: a photo this window said was not kept is not called unread as it comes to the front", async () => {
  installLocks();
  onTestFinished(removeLocks);
  await startDiary();
  const originals = refuse("add", "photoIntake");
  const places = refuse("put", "photoSlots");
  pick("a");
  await strip(1);
  originals.mockRestore();
  places.mockRestore();
  // a place another, closed window left, judged after this window's
  await addPlace(LAST);
  comeToFront();
  await waitFor(() => expect(tiles()).toEqual(["failed", "failed"]), PICK_WAIT);
  expect(told.photo).toHaveBeenCalledTimes(1);
});

test("record.photo.27: a photo kept without a place, said not to have got on, is not tried or told again as the window comes to the front", async () => {
  installLocks();
  onTestFinished(removeLocks);
  const { asked } = slowFirst();
  await startDiary();
  takeUploads();
  // an original of the version before places: no row of its own to mark
  await keepOriginal(FIRST, "x");
  const photos = refuse("add", "photos");
  const notices = noticesOf(m.record_photo_reduce_failed({ count: 1 }));
  await openDiary();
  await waitFor(() => expect(notices()).toBe(1), PICK_WAIT);
  photos.mockRestore();
  await keepOriginal(LAST, "z");
  comeToFront();
  await waitFor(() => expect(onServer()).toEqual(["z"]), PICK_WAIT);
  expect(asked).toEqual(["x", "z"]);
  expect(notices()).toBe(1);
});

/** The store takes the next judging and never answers it; says whether it has taken it. */
const silentJudging = async (): Promise<() => boolean> => {
  const store = await openStoreOfApp();
  if (store === undefined) throw new Error("the store is not open");
  const real = store.transaction.bind(store);
  let hung = false;
  // the judging is the one transaction over four tables
  const spy = vi.spyOn(store, "transaction").mockImplementation(((...asked: unknown[]) => {
    if (!hung && Array.isArray(asked[1]) && asked[1].length === 4) {
      hung = true;
      return new Promise(() => undefined);
    }
    return (real as (...each: unknown[]) => unknown)(...asked);
  }) as typeof store.transaction);
  onTestFinished(() => spy.mockRestore());
  return () => hung;
};

test("record.photo.26: a judging the store never answers does not stop the next one", async () => {
  installLocks();
  try {
    await startDiary();
    const hung = await silentJudging();
    await addPlace(FIRST);
    await waitFor(() => expect(hung()).toBe(true), PICK_WAIT);
    comeToFront();
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
  } finally {
    removeLocks();
  }
});

test("record.photo.27: an original is made small by the look whose judging the store did not answer", async () => {
  installLocks();
  try {
    await startDiary();
    takeUploads();
    const hung = await silentJudging();
    await keepOriginal(FIRST, "x");
    // the place turning up is looked at once, and nothing looks again
    await addPlace(FIRST, { original: true });
    await waitFor(() => expect(onServer()).toEqual(["x"]), PICK_WAIT);
    expect(hung()).toBe(true);
  } finally {
    removeLocks();
  }
});

test("record.photo.26: a closed window's place is judged while another window goes on picking", async () => {
  installLocks();
  try {
    await startDiary();
    const closed = await holdLock(`nabom-photo-row:${FIRST}`);
    await holdLock(`nabom-photo-row:${SECOND}`);
    // both in one write, so one look finds the two held and waits on them together
    const store = await openStoreOfApp();
    const resumed = watchResume();
    await store?.photoSlots.bulkAdd(
      [FIRST, SECOND].map((id, at) => ({
        id,
        day: todayOf(),
        order: Date.now() + at,
        original: false,
      })),
    );
    // that look has found both held before the first is let go
    await resumed();
    await waitFor(() => expect(tiles()).toEqual(["turning", "turning"]), PICK_WAIT);
    await act(async () => closed.release());
    await waitFor(() => expect(tiles()).toEqual(["failed", "turning"]), PICK_WAIT);
  } finally {
    removeLocks();
  }
});

test("record.photo.27: a place this window picked, tried again in another window that closes, is made here", async () => {
  installLocks();
  try {
    reducing({ b: "other" });
    await startDiary();
    takeUploads();
    pick("b");
    await strip(1);
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
    reducing();
    const store = await openStoreOfApp();
    const [slot] = (await store?.photoSlots.toArray()) ?? [];
    if (slot === undefined) throw new Error("the place was not kept");
    const { failed: _, ...turning } = slot;
    const other = await holdLock(`nabom-photo-row:${slot.id}`);
    await store?.photoSlots.put(turning);
    await waitFor(() => expect(tiles()).toEqual(["turning"]), PICK_WAIT);
    await act(async () => other.release());
    await waitFor(() => expect(onServer()).toEqual(["b"]), PICK_WAIT);
  } finally {
    removeLocks();
  }
});

test("record.photo.22: a photo this window holds, erased in another window, does not come back on a second try", async () => {
  await startDiary();
  takeUploads();
  // the device refuses the original and takes the mark on the place: only this page has the photo
  const originals = refuse("add", "photoIntake");
  pick("b");
  const alert = await strip(1);
  originals.mockRestore();
  await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
  const store = await openStoreOfApp();
  // what 지우기 in another window does to the device
  await store?.photoSlots.clear();
  await waitFor(() => expect(tiles()).toEqual([]), PICK_WAIT);
  press(alert, m.record_photo_retry());
  await stripGone();
  // a photo picked after the second try goes up after whatever that one sent
  pick("c");
  await waitFor(() => expect(onServer()).toContain("c"), PICK_WAIT);
  expect(onServer()).toEqual(["c"]);
});
