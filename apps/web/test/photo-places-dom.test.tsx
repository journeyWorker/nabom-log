// @vitest-environment jsdom
/**
 * A picked photo that could not be read or made small keeps its place on its day until the person tries it again, chooses
 * another one for it or erases it, on the sheet a press on it opens. What a closed app and the version before this one
 * leave is in `photo-places-restart-dom`.
 */
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { screen, useApp, waitFor, within } from "./support/dom.tsx";
import { rowsInTable } from "./support/device-store.ts";
import { eraseFromSheet, sheet, sheetGone } from "./support/photo-pick.ts";
import {
  cellSays,
  chooseFor,
  diary,
  failedTiles,
  made,
  onServer,
  openDiary,
  openSheet,
  pick,
  press,
  reducingOn,
  refuseReads,
  retryAll,
  startDiary,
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

useApp();

const reducing = reducingOn(reduce.next);

beforeEach(() => {
  reduce.next.mockReset();
  tagOfId.clear();
  reducing();
});

test("record.photo.21 record.photo.22 record.photo-status.40: every picked file is read in the picking event, and one the device cannot keep does not stop the others and goes into its own place on a second try", async () => {
  await startDiary();
  takeUploads();
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const add = IDBObjectStore.prototype.add;
  const full = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    const row = asked[0] as { file?: { data: ArrayBuffer } };
    if (this.name === "photoIntake" && new TextDecoder().decode(row.file?.data) === "b")
      throw new DOMException("the storage is full", "QuotaExceededError");
    return add.apply(this, asked);
  });
  const reads = vi.spyOn(FileReader.prototype, "readAsArrayBuffer");
  try {
    pick("a", "b", "c");
    // nothing is awaited here: a read begun later can fail on some devices
    expect(reads.mock.calls.map(([file]) => (file as File).name)).toEqual([
      "a.jpg",
      "b.jpg",
      "c.jpg",
    ]);
    reads.mockRestore();
    await cellSays(1);
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    const open = await openSheet();
    expect(open.textContent).toContain(m.record_photo_why_storage());
    full.mockRestore();
    press(open, m.record_photo_retry());
    await sheetGone();
    await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
  } finally {
    reads.mockRestore();
    full.mockRestore();
  }
});

test("record.photo.22 record.photo-status.09: a photo that could not be read keeps the second place through a restart, and another one chosen goes into it, the rest after the day's", async () => {
  await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    // nothing opens by itself after a restart, and a place is no photo of the day
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeNull();

    const open = await openSheet();
    expect(open.textContent).toContain(m.record_photo_why_read());
    expect(within(open).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
    takeUploads();
    chooseFor(open, "again", "more");
    await sheetGone();
    await waitFor(() => expect(onServer()).toEqual(["a", "again", "c", "more"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["a", "again", "c", "more"]), PICK_WAIT);
    expect(await rowsInTable("photoSlots")).toEqual([]);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.23 record.photo-status.32: after the sheet is left with nothing chosen, photos added by 사진 추가 go to the end and the place stays", async () => {
  const user = await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
    await openSheet();
    await user.keyboard("{Escape}");
    await sheetGone();
    pick("d");
    await waitFor(() => expect(onServer()).toEqual(["a", "c", "d"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c", "d"]), PICK_WAIT);
    await cellSays(1);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.24 record.photo.25 record.photo-status.08: an unread photo and an unopenable one are each told apart by where they stand and say their own reason", async () => {
  reducing({ c: "format" });
  await startDiary();
  takeUploads();
  const reads = refuseReads(["a"]);
  try {
    pick("a", "b", "c", "d");
    await cellSays(2);
    await waitFor(() => expect(tiles()).toEqual(["failed", "b", "failed", "d"]), PICK_WAIT);
    // record.photo.25: the photo between them is named by its tile too
    expect(failedTiles().map((tile) => tile.getAttribute("aria-label"))).toEqual([
      m.record_photo_name_failed({ n: 1 }),
      m.record_photo_name_failed({ n: 3 }),
    ]);
    expect(screen.getByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeTruthy();
    const unread = await openSheet(0);
    expect(unread.textContent).toContain(m.record_photo_why_read());
    chooseFor(unread, "again", "more");
    await sheetGone();
    await waitFor(() => expect(onServer()).toEqual(["again", "b", "d", "more"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["again", "b", "failed", "d", "more"]), PICK_WAIT);
    const format = await openSheet();
    expect(format.textContent).toContain(m.record_photo_why_format());
    expect(within(format).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.24 record.photo-status.06: the cell's 다시 해보기 makes a kept original again and leaves the unopenable one", async () => {
  let fails = true;
  reduce.next.mockImplementation(async (photo: Blob) => {
    const tag = await textOf(photo);
    if (tag === "b") throw new PhotoUnreadable("cannot open it", "format");
    if (fails && tag === "c") throw new PhotoUnreadable("worker died", "other");
    return made(photo);
  });
  await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await cellSays(2);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "failed"]), PICK_WAIT);
  fails = false;
  await retryAll();
  await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
});

test("record.photo.25 record.photo-status.10: only 지우기 with its question answered takes a place away, for good", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);

  press(await openSheet(), m.record_photo_erase());
  const question = await screen.findByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: m.common_cancel() }));
  // the sheet is there again, and nothing was taken away
  await sheet();
  await user.keyboard("{Escape}");
  await sheetGone();
  expect(tiles()).toEqual(["a", "failed"]);

  await eraseFromSheet(await openSheet());
  await sheetGone();
  await waitFor(() => expect(tiles()).toEqual(["a"]), PICK_WAIT);
  expect(await rowsInTable("photoSlots")).toEqual([]);
  const resumed = watchResume();
  await openDiary();
  await resumed();
  expect(tiles()).toEqual(["a"]);
});

/** The device takes nothing new into `tables` from here on, as a full one. */
const refuseNew = (tables: ReadonlyArray<string>) => {
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const add = IDBObjectStore.prototype.add;
  return vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (tables.includes(this.name))
      throw new DOMException("the storage is full", "QuotaExceededError");
    return add.apply(this, asked);
  });
};

test("record.photo-status.34: another photo that cannot be read or kept is said, and the old one and its sheet stay, after a restart too", async () => {
  reducing({ b: "size" });
  await startDiary();
  takeUploads();
  pick("a", "b");
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  const reads = refuseReads(["lost"]);
  const full = refuseNew(["photoSlots"]);
  try {
    const open = await openSheet();
    chooseFor(open, "lost");
    expect(await screen.findByText(m.record_photo_why_read(), {}, PICK_WAIT)).toBeTruthy();
    const another = within(open).getByRole("button", { name: m.record_photo_choose_other() });
    await waitFor(() => expect(another.getAttribute("aria-disabled")).toBeNull(), PICK_WAIT);
    chooseFor(open, "again");
    expect(await screen.findByText(m.errors_device_full(), {}, PICK_WAIT)).toBeTruthy();
    expect(open.isConnected).toBe(true);
    expect(open.textContent).toContain(m.record_photo_why_size());
  } finally {
    reads.mockRestore();
    full.mockRestore();
  }
  await openDiary();
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  expect(onServer()).toEqual(["a"]);
});

test("record.photo-status.06: a photo the device still does not take on 다시 해보기 is told, the button takes another press, and it goes up once the device takes it", async () => {
  await startDiary();
  takeUploads();
  const full = refuseNew(["photoIntake"]);
  try {
    // the pick is the first save that fails, the press the second
    pick("a");
    await cellSays(1);
    await retryAll();
    expect(await screen.findByText(m.errors_device_full(), {}, PICK_WAIT)).toBeTruthy();
    const button = within(diary()).getByRole("button", { name: m.record_photo_retry() });
    await waitFor(() => expect(button.getAttribute("aria-disabled")).toBeNull(), PICK_WAIT);
    expect(onServer()).toEqual([]);
  } finally {
    full.mockRestore();
  }
  await retryAll();
  await waitFor(() => expect(onServer()).toEqual(["a"]), PICK_WAIT);
});
