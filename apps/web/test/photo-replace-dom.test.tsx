// @vitest-environment jsdom
/**
 * `다른 사진 고르기` on the device: the old photo is there until the new one is, whatever goes wrong between, and no picked
 * file is lost or kept twice. What the sheet does with it is asked of the screen elsewhere.
 */
import { beforeEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import type { PhotoReplaced } from "~/shared/outbox/index.ts";
import type { NabomDb, PhotoSlotRow } from "~/shared/outbox/db.ts";
import { newId } from "~/shared/lib/ids.ts";
import { serverIs, useApp } from "./support/dom.tsx";
import {
  attachRow,
  launch,
  onLine,
  onServer,
  OWNER,
  photoRows,
  putFiles,
  takeFiles,
  today,
  WITHIN,
} from "./support/photo-line.ts";
import { made, refuseReads, textOf } from "./support/photo-order.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));

useApp();
beforeEach(() => {
  reduce.next.mockReset();
  reduce.next.mockImplementation(made);
});

const shot = (tag: string): File => new File([tag], `${tag}.jpg`, { type: "image/jpeg" });

const start = async () => {
  serverIs({ empty: true });
  takeFiles();
  const launched = await launch();
  const { store, outbox } = launched;
  const { photoSlotRows } = await import("~/shared/outbox/photo-slots.ts");
  // what the screens hold of the device, as with the app open
  await outbox.warmDeviceRows(OWNER);
  onTestFinished(outbox.watchPhotoSlots(OWNER));
  /** Picks `tags` for the place of `id`: how it went with that one, and what the person was told could not be kept. */
  const pickFor = async (id: string, ...tags: ReadonlyArray<string>) => {
    const how: PhotoReplaced[] = [];
    const unkept: unknown[] = [];
    // the person presses what is drawn: the places the test put there are read by then
    const there = await store.photoSlots.count();
    await vi.waitFor(() => expect(photoSlotRows.rowsOf(OWNER)).toHaveLength(there));
    await outbox.pickPhotoIntake(
      OWNER,
      {
        date: { day: today, today },
        files: tags.map(shot),
        known: [],
        replace: { id, done: (each) => how.push(each) },
      },
      WITHIN,
      new AbortController().signal,
      {
        onLine: () => undefined,
        unkept: (error) => unkept.push(error),
        detached: () => undefined,
      },
    );
    return { how, unkept };
  };
  return { ...launched, pickFor };
};

const addSlot = async (
  store: NabomDb,
  order: number,
  more: Partial<PhotoSlotRow> = {},
): Promise<string> => {
  const id = newId("pho");
  await store.photoSlots.add({
    id,
    day: today,
    order,
    original: false,
    failed: "read",
    ...more,
  });
  return id;
};

const refusedPhoto = async (store: NabomDb, order: number): Promise<string> => {
  const id = newId("pho");
  await putFiles(store, id);
  await store.rejected.add({ ...attachRow(id, order), code: "PHOTO_INVALID", message: "x" });
  return id;
};

/** The photos on the line, in their order: the tag of a picked one, `old` for the ones a test put there. */
const line = async (store: NabomDb): Promise<ReadonlyArray<string>> => {
  const rows = (await store.outbox.toArray()).filter((row) => row.operation === "photos.attach");
  const inputs = rows
    .map((row) => row.input as { readonly id: string; readonly order: number })
    .toSorted((a, b) => a.order - b.order);
  return Promise.all(
    inputs.map(async ({ id }) => {
      const file = (await store.photos.get(id))?.image as { data: ArrayBuffer } | undefined;
      const text = new TextDecoder().decode(file?.data);
      return text.startsWith("image ") ? "old" : text;
    }),
  );
};

/** The device takes nothing new into `table`, as a full one. */
const refuseNew = (table: string) => {
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const add = IDBObjectStore.prototype.add;
  const full = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === table) throw new DOMException("the storage is full", "QuotaExceededError");
    return add.apply(this, asked);
  });
  onTestFinished(() => full.mockRestore());
};

/* where a photo that did not get on can be: each is put there by the test */
const OLD: ReadonlyArray<readonly [string, (store: NabomDb, order: number) => Promise<string>]> = [
  ["a place that could not be read", (store, order) => addSlot(store, order)],
  ["a photo on the line", (store, order) => onLine(store, order)],
  ["a refused photo", refusedPhoto],
];

describe("record.photo-status.09: the new photo stands where the old one stood", () => {
  test.each(OLD)("record.photo-status.09: %s", async (_, put) => {
    const { store, pickFor } = await start();
    await onLine(store, 1);
    const id = await put(store, 2);
    await onLine(store, 3);
    const { how, unkept } = await pickFor(id, "new");
    expect(how).toEqual([{ by: expect.stringMatching(/^pho_/) }]);
    expect(unkept).toEqual([]);
    expect(await line(store)).toEqual(["old", "new", "old"]);
    const left = await photoRows(store);
    expect(left).toMatchObject({ slots: [], originals: [], rejected: [] });
    expect(left.files).not.toContain(id);
  });
});

describe("record.photo-status.34: a new photo that cannot be read or kept leaves the old one as it was", () => {
  test.each(OLD)("record.photo-status.34: %s", async (_, put) => {
    const { store, pickFor } = await start();
    const id = await put(store, 1);
    const before = await photoRows(store);

    const reads = refuseReads(["lost"]);
    const unread = await pickFor(id, "lost");
    reads.mockRestore();
    expect(unread.how).toEqual(["unchanged"]);
    expect(unread.unkept).toHaveLength(1);
    expect(await photoRows(store)).toEqual(before);

    // the old one is taken off first in the transaction: its last write is the one that fails
    refuseNew("photoSlots");
    const full = await pickFor(id, "new");
    expect(full.how).toEqual(["unchanged"]);
    expect(full.unkept).toHaveLength(1);
    expect(await photoRows(store)).toEqual(before);
  });

  test("record.photo-status.34: an app closed while the new one is read has the old one alone", async () => {
    const { store, outbox } = await start();
    const id = await onLine(store, 1);
    const before = await photoRows(store);
    const reads = refuseReads(["slow"], true);
    onTestFinished(() => reads.mockRestore());
    const closed = new AbortController();
    void outbox.pickPhotoIntake(
      OWNER,
      {
        date: { day: today, today },
        files: [shot("slow"), shot("more")],
        known: [],
        replace: { id, done: () => undefined },
      },
      WITHIN,
      closed.signal,
      { onLine: () => undefined, unkept: () => undefined, detached: () => undefined },
    );
    // what was picked beside it has its own place at once, so it is not lost without a word
    await vi.waitFor(async () => expect(await store.photoIntake.count()).toBe(1));
    closed.abort();
    const after = await photoRows(store);
    expect(after).toMatchObject({ outbox: before.outbox, files: before.files });
    expect(after.slots).toHaveLength(1);
  });
});

describe("record.photo-status.36: the old photo went up, or another window took it off, while a file was chosen", () => {
  test("record.photo-status.36: nothing is taken off, and each file is kept once, behind the day's photos in the order they were picked", async () => {
    const { store, pickFor, flush } = await start();
    const batch = "pick";
    const pressed = await addSlot(store, 1, { batch });
    const unread = await addSlot(store, 2, { batch });
    const up = await onLine(store, 3);
    await flush();
    // the screen has both places when the files are chosen; the store lets go of the pressed one as they are read
    const { erasePhoto } = await import("~/shared/outbox/photo-erase.ts");
    const reads = vi.spyOn(FileReader.prototype, "readAsArrayBuffer");
    onTestFinished(() => reads.mockRestore());
    // oxlint-disable-next-line typescript/unbound-method -- Called with the active FileReader as receiver.
    const read = Blob.prototype.arrayBuffer;
    reads.mockImplementation(function (this: FileReader, file) {
      void erasePhoto(OWNER, pressed, WITHIN)
        .then(() => read.call(file))
        .then((data) => {
          Object.defineProperty(this, "result", { value: data });
          this.dispatchEvent(new Event("load"));
        });
    });
    const { how } = await pickFor(pressed, "a", "b", "c");
    expect(how).toEqual(["gone"]);
    expect(onServer()).toEqual([up]);
    expect(await line(store)).toEqual(["a", "b", "c"]);
    // the other place of its pick is not filled either
    expect((await store.photoSlots.toArray()).map((slot) => slot.id)).toEqual([unread]);
  });
});

describe("record.photo-status.26: several files chosen for a place that could not be read", () => {
  test("record.photo-status.26: they fill the unread places of its pick from the pressed one on, and what is left over goes last", async () => {
    const { store, pickFor } = await start();
    const batch = "pick";
    const first = await addSlot(store, 1, { batch, closed: true });
    const pressed = await addSlot(store, 2, { batch, closed: true });
    const other = await addSlot(store, 3, { batch: "another pick" });
    const format = await addSlot(store, 4, { batch, failed: "format" });
    const third = await addSlot(store, 5, { batch, closed: true });
    await onLine(store, 6);
    const { how } = await pickFor(pressed, "a", "b", "c", "d");
    expect(how).toHaveLength(1);
    // the pressed one is the second place, then the first and the third
    expect(await line(store)).toEqual(["b", "a", "c", "old", "d"]);
    const left = (await store.photoSlots.toArray()).map((slot) => slot.id);
    expect(left.toSorted()).toEqual([other, format].toSorted());
    expect(left).not.toContain(first);
    expect(left).not.toContain(third);
  });

  test("record.photo-status.26: a place an older build wrote, and one with another cause, take one file each", async () => {
    const { store, pickFor } = await start();
    const unread = await addSlot(store, 1);
    await addSlot(store, 2);
    await pickFor(unread, "a", "b");
    expect(await line(store)).toEqual(["a", "b"]);
    expect(await store.photoSlots.count()).toBe(1);
  });

  test("record.photo-status.26: a place filled with a photo that cannot be read again is still of its pick", async () => {
    const { store, pickFor } = await start();
    const batch = "pick";
    const pressed = await addSlot(store, 1, { batch });
    await addSlot(store, 2, { batch });
    reduce.next.mockImplementation(async (photo: Blob) => {
      if ((await textOf(photo)) === "broken") throw new Error("the worker died");
      return made(photo);
    });
    await pickFor(pressed, "broken");
    const slots = (await store.photoSlots.toArray()).toSorted((a, b) => a.order - b.order);
    expect(slots.map((slot) => [slot.failed, slot.batch])).toEqual([
      ["other", batch],
      ["read", batch],
    ]);
  });
});
