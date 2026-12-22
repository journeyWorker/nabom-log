// @vitest-environment jsdom
/**
 * The place of a picked photo that could not be read or made small (`photo-places-dom`), through a restart, on another
 * account, and through the version before this one.
 */
import { act, fireEvent } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import type * as TelemetryModule from "~/shared/telemetry/index.ts";
import {
  goOffline,
  goOnline,
  goTo,
  mockState,
  openApp,
  screen,
  serverBackToMock,
  serverSaysViewerIs,
  settle,
  useApp,
  waitFor,
  within,
} from "./support/dom.tsx";
import { rowsInTable, storeNameOf, SEED_OWNER } from "./support/device-store.ts";
// after the support: dexie takes the IndexedDB the page has when it is first imported
import Dexie from "dexie";
import { holdLock, installLocks, removeLocks } from "./support/locks.ts";
import {
  failedTiles,
  made,
  onServer,
  openDiary,
  pick,
  press,
  reducingOn,
  refuseReads,
  startDiary,
  strip,
  tagOfId,
  takeUploads,
  textOf,
  tiles,
  URL_OF_DAY,
  PICK_WAIT,
} from "./support/photo-order.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));
const told = vi.hoisted(() => ({ photo: vi.fn(), device: vi.fn() }));
vi.mock("~/shared/telemetry/index.ts", async (original) => {
  const real = await original<typeof TelemetryModule>();
  return {
    ...real,
    reportPhotoFailure: told.photo,
    reportDeviceWriteFailure: told.device,
  };
});

useApp();

const reducing = reducingOn(reduce.next);

/* the open launch's own store: `openApp` reads the modules anew, so a static import would be another copy of them */
const openStoreOfApp = async () =>
  (await import("~/shared/outbox/index.ts")).openStoreOf(SEED_OWNER);

/**
 * Gives the page the Web Locks and says when the resume of `owner` that begins after this call has ended (it ends with
 * the reducer's turn): that something did not happen is only known then. The locks are taken away again.
 */
const watchResume = (owner: string = SEED_OWNER) => {
  installLocks();
  const asked = vi.spyOn(navigator.locks, "request");
  return async (): Promise<void> => {
    const turn = () => asked.mock.calls.findIndex(([name]) => name === `nabom-photos:${owner}`);
    await waitFor(() => expect(turn()).not.toBe(-1), PICK_WAIT);
    await act(async () => {
      await asked.mock.results[turn()]?.value;
    });
    asked.mockRestore();
    removeLocks();
  };
};

beforeEach(() => {
  reduce.next.mockReset();
  told.photo.mockReset();
  told.device.mockReset();
  tagOfId.clear();
  reducing();
});

test("record.photo.26: photos the app closed on before they were read come back as places with one notice", async () => {
  await startDiary();
  const reads = refuseReads(["b", "c"], true);
  try {
    takeUploads();
    pick("a", "b", "c");
    // a is kept, the other two never finish: what a close in the middle of the reads leaves
    await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(1), PICK_WAIT);
    await openDiary();
    expect(
      await screen.findByText(m.record_photo_reduce_failed({ count: 2 }), {}, PICK_WAIT),
    ).toBeTruthy();
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "failed"]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
  expect(told.photo).toHaveBeenCalledTimes(2);
  for (const [error, file] of told.photo.mock.calls) {
    expect((error as PhotoUnreadable).failure?.stage).toBe("resume");
    expect(file).toBeUndefined();
  }
});

test("record.photo.26: a lost place says so at once, while a kept original is still being made small again", async () => {
  reduce.next.mockImplementation(() => new Promise(() => undefined));
  await startDiary();
  takeUploads();
  const reads = refuseReads(["b"], true);
  try {
    pick("a", "b");
    await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(1), PICK_WAIT);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["turning", "failed"]), PICK_WAIT);
    // and the words come at once too, not when the kept original is done with
    expect(
      await screen.findByText(m.record_photo_reduce_failed({ count: 1 }), {}, PICK_WAIT),
    ).toBeTruthy();
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.26: a place another window is still reading is not called unread", async () => {
  await startDiary();
  const day = todayOf();
  const id = "pho_00000000-0000-7000-8000-000000000003";
  const row = { id, day, order: Date.now(), original: false };
  const store = await openStoreOfApp();
  await store?.photoSlots.add(row);
  const resumed = watchResume();
  try {
    await holdLock(`nabom-photo-row:${id}`);
    await openDiary();
    await resumed();
    expect(await rowsInTable("photoSlots")).toEqual([row]);
    expect(tiles()).toEqual(["turning"]);
    expect(told.photo).not.toHaveBeenCalled();
  } finally {
    removeLocks();
  }
});

test("record.photo.26: a lost place is said while another window is making photos small", async () => {
  await startDiary();
  const id = "pho_00000000-0000-7000-8000-000000000005";
  const store = await openStoreOfApp();
  await store?.photoSlots.add({ id, day: todayOf(), order: Date.now(), original: false });
  installLocks();
  try {
    await holdLock(`nabom-photos:${SEED_OWNER}`);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["failed"]), PICK_WAIT);
    expect(
      await screen.findByText(m.record_photo_reduce_failed({ count: 1 }), {}, PICK_WAIT),
    ).toBeTruthy();
  } finally {
    removeLocks();
  }
});

test("record.photo.27: a kept original that fails again stays marked when the device cannot write the mark either", async () => {
  reduce.next.mockImplementation(() => new Promise(() => undefined));
  await startDiary();
  takeUploads();
  pick("a");
  await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(1), PICK_WAIT);
  reducing();
  // the storage is full from here on: neither the made photo nor the mark of its failure is kept
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const add = IDBObjectStore.prototype.add;
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const put = IDBObjectStore.prototype.put;
  const full = () => new DOMException("the storage is full", "QuotaExceededError");
  const adds = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === "photos") throw full();
    return add.apply(this, asked);
  });
  const puts = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === "photoSlots") throw full();
    return put.apply(this, asked);
  });
  try {
    const resumed = watchResume();
    await openDiary();
    await resumed();
    // the places are read again, for another day's row: the device still says nothing failed
    const store = await openStoreOfApp();
    await store?.photoSlots.add({
      id: "pho_00000000-0000-7000-8000-000000000006",
      day: "2000-01-01",
      order: 1,
      original: false,
    });
    // dynamic on purpose, as `openApp`'s are: the module of the open launch
    const { photoSlotRows } = await import("~/shared/outbox/photo-slots.ts");
    await waitFor(() => expect(photoSlotRows.rowsOf(SEED_OWNER)).toHaveLength(2), PICK_WAIT);
    expect(tiles()).toEqual(["failed"]);
  } finally {
    adds.mockRestore();
    puts.mockRestore();
  }
});

test("record.photo.27: a photo whose original is kept is made again after a restart, in its place, without a new choice", async () => {
  let fails = true;
  reduce.next.mockImplementation(async (photo: Blob) => {
    if (fails && (await textOf(photo)) === "b") throw new PhotoUnreadable("worker died", "other");
    return made(photo);
  });
  await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await strip(1);
  await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
  fails = false;
  reduce.next.mockClear();
  const resumed = watchResume();
  await openDiary();
  takeUploads();
  await resumed();
  // a failed photo waits for the person, even with its original on the device
  expect(reduce.next).not.toHaveBeenCalled();
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
  fireEvent.click(failedTiles()[0] as HTMLElement);
  press(await strip(1), m.record_photo_retry());
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
  expect(await rowsInTable("photoSlots")).toEqual([]);
  expect(await rowsInTable("photoIntake")).toEqual([]);
});

test("record.photo.28: another account sees none of the places and sends none of the photos", async () => {
  await startDiary();
  const reads = refuseReads(["b"]);
  try {
    goOffline();
    pick("a", "b");
    await strip(1);
    await waitFor(async () => expect(await rowsInTable("outbox")).toHaveLength(1), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
  serverSaysViewerIs({ id: "usr_other", name: "봄이" });
  takeUploads();
  const resumed = watchResume("usr_other");
  await openDiary();
  goOnline();
  // as above: the open launch's own store
  const { openStoreOf } = await import("~/shared/outbox/index.ts");
  await waitFor(() => expect(openStoreOf("usr_other")).toBeDefined(), PICK_WAIT);
  await resumed();
  expect(tiles()).toEqual([]);
  expect(mockState().record.uploads).toEqual([]);

  serverBackToMock();
  takeUploads();
  await openDiary();
  await waitFor(() => expect(onServer()).toEqual(["a"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
});

test("record.photo.29: a day with a place is never drawn without it, so nothing under it moves", async () => {
  reducing({ a: "format" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["failed", "b"]), PICK_WAIT);

  const drawn = new Set<string>();
  const watch = new MutationObserver(() => {
    const grid = document.querySelector("section ul:not([inert] *)");
    if (
      grid !== null &&
      within(grid as HTMLElement).queryByRole("button", { name: m.record_photo_add() })
    )
      drawn.add(tiles().join(" "));
  });
  watch.observe(document.body, { childList: true, subtree: true });
  try {
    // left and come back to, and then closed and opened again
    await goTo("/day");
    await goTo(URL_OF_DAY);
    await toReviewStep(user, "diary");
    await settle();
    const resumed = watchResume();
    await openDiary();
    await resumed();
  } finally {
    watch.disconnect();
  }
  expect([...drawn]).toEqual(["failed b"]);
});

test("record.photo.29: places the store says after a day was drawn without them are not put into it", async () => {
  reducing({ a: "format" });
  await startDiary();
  takeUploads();
  pick("a", "b");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["failed", "b"]), PICK_WAIT);

  // another connection holds the places: whoever reads them waits until it lets go
  const holder = new Dexie(storeNameOf(SEED_OWNER));
  await holder.open();
  const taken = Promise.withResolvers<void>();
  const done = Promise.withResolvers<void>();
  const holding = holder.transaction("rw", "photoSlots", async () => {
    await holder.table("photoSlots").count();
    taken.resolve();
    await Dexie.waitFor(done.promise);
  });
  installLocks();
  try {
    await taken.promise;
    // the originals wait their turn behind another window; only the places are judged meanwhile, behind the holder
    await holdLock(`nabom-photos:${SEED_OWNER}`);
    const { user } = await openApp(URL_OF_DAY);
    await toReviewStep(user, "line");
    await user.click(screen.getByRole("button", { name: m.record_next() }));
    await waitFor(() => expect(tiles()).toEqual(["b"]), PICK_WAIT);
    done.resolve();
    // dynamic on purpose, as `openApp`'s are: the module of the open launch
    const { photoSlotRows } = await import("~/shared/outbox/photo-slots.ts");
    await waitFor(() => expect(photoSlotRows.answered(SEED_OWNER)).toBe(true), PICK_WAIT);
    await settle();
    expect(tiles()).toEqual(["b"]);
  } finally {
    done.resolve();
    await holding;
    holder.close();
    removeLocks();
  }
});

test("record.photo.30: after a version that does not know of places handled the originals, no notice comes and no place is left", async () => {
  reducing({ b: "other", c: "other" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c", "d");
  await strip(2);
  await waitFor(() => expect(onServer()).toEqual(["a", "d"]), PICK_WAIT);
  const kept = (await rowsInTable("photoIntake")) as ReadonlyArray<{
    id: string;
    file: { data: ArrayBuffer };
  }>;
  const [id, dropped] = ["b", "c"].map(
    (tag) => kept.find((row) => new TextDecoder().decode(row.file.data) === tag)?.id ?? "",
  ) as [string, string];
  await goTo("/day");
  // the version before this one: it declares two versions of the database, and opens the newer one all the same
  const old = new Dexie(storeNameOf(SEED_OWNER));
  old.version(1).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
    photos: "id, owner",
    drafts: "[owner+key]",
  });
  old.version(2).stores({ photoIntake: "id" });
  const done = "pho_00000000-0000-7000-8000-000000000004";
  try {
    // it makes the kept originals again: one gets on the day, without a place; one fails again and is deleted
    expect(await old.table("photoIntake").count()).toBe(2);
    await old.table("photoIntake").bulkDelete([id, dropped]);
    tagOfId.set(id, "b");
    mockState().record.uploads.push(id);
    mockState().record.photos.push({ id, day: todayOf(), order: Date.now() + 1000 });
    // and a place whose photo is still on its way, though nothing is left of its file
    await old.table("outbox").add({
      owner: SEED_OWNER,
      key: "0198a000-0000-7000-8000-000000000001",
      operation: "photos.attach",
      input: { id: done, day: todayOf(), today: todayOf() },
      createdAt: Date.now(),
    });
  } finally {
    old.close();
  }
  const store = await openStoreOfApp();
  await store?.photoSlots.add({
    id: done,
    day: todayOf(),
    order: Date.now(),
    original: false,
  });
  mockState().record.uploads.push(done);
  tagOfId.set(done, "done");

  const resumed = watchResume();
  await openDiary();
  takeUploads();
  await waitFor(() => expect(tiles()).toContain("b"), PICK_WAIT);
  await resumed();
  expect(screen.queryByText(m.record_photo_reduce_failed({ count: 1 }))).toBeNull();
  expect(screen.queryByText(m.record_photo_reduce_failed({ count: 2 }))).toBeNull();
  expect(failedTiles()).toEqual([]);
  await user.click(
    screen.getByRole("button", { name: m.record_photo_open({ n: tiles().indexOf("b") + 1 }) }),
  );
  await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
  await waitFor(() => expect(tiles()).not.toContain("b"), PICK_WAIT);
  await settle();
  expect(failedTiles()).toEqual([]);
  expect(await rowsInTable("photoSlots")).toEqual([]);
});
