// @vitest-environment jsdom
/**
 * A picked photo that could not be read or made small keeps its place on its day until the person tries it again or
 * erases it. What a closed app and the version before this one leave is in `photo-places-restart-dom`.
 */
import { act, fireEvent } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { screen, useApp, waitFor, within } from "./support/dom.tsx";
import { rowsInTable, SEED_OWNER } from "./support/device-store.ts";
import { stripGone } from "./support/photo-pick.ts";
import {
  chooseNext,
  failedTiles,
  made,
  onServer,
  openDiary,
  openStoreOfApp,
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

test("record.photo.21: one photo the device cannot keep does not stop the others, and goes into its own place on a second try", async () => {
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
  try {
    pick("a", "b", "c");
    const alert = await strip(1);
    expect(alert.textContent).toContain(m.record_photo_why_storage());
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    full.mockRestore();
    press(alert, m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
  } finally {
    full.mockRestore();
  }
});

test("record.photo.22: a photo that could not be read keeps the second place through a restart, and a new choice goes into it", async () => {
  await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    press(await strip(1), m.common_close());
    await stripGone();
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    // nothing opens by itself after a restart, and a place is no photo of the day
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeNull();

    fireEvent.click(failedTiles()[0] as HTMLElement);
    const alert = await strip(1);
    expect(alert.textContent).toContain(m.record_photo_why_read());
    takeUploads();
    chooseNext("again", "more");
    press(alert, m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["a", "again", "c", "more"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["a", "again", "c", "more"]), PICK_WAIT);
    expect(await rowsInTable("photoSlots")).toEqual([]);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.22: while another photo is being made small, an unread place shows 다시 해보기 and it takes no press yet", async () => {
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "a") await slow.promise;
    return made(photo);
  });
  await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b");
    await waitFor(() => expect(failedTiles()).toHaveLength(1), PICK_WAIT);
    fireEvent.click(failedTiles()[0] as HTMLElement);
    const again = within(await strip(1)).getByRole("button", { name: m.record_photo_retry() });
    expect(again).toHaveProperty("disabled", true);
    slow.resolve();
    await waitFor(() => expect(again).toHaveProperty("disabled", false), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.23: after a chooser left with nothing, photos added by 사진 추가 go to the end and the place stays", async () => {
  const user = await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    await strip(1);
    await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
    // `다시 해보기` opens the chooser, and the person leaves it
    press(await strip(1), m.record_photo_retry());
    await user.click(screen.getByRole("button", { name: m.record_photo_add() }));
    pick("d");
    await waitFor(() => expect(onServer()).toEqual(["a", "c", "d"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c", "d"]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.24: a strip of an unread photo and an unopenable one says the read, and its second try fills the unread place alone", async () => {
  reducing({ c: "format" });
  await startDiary();
  takeUploads();
  const reads = refuseReads(["a"]);
  try {
    pick("a", "b", "c", "d");
    const alert = await strip(2);
    expect(alert.textContent).toContain(m.record_photo_why_read());
    await waitFor(() => expect(tiles()).toEqual(["failed", "b", "failed", "d"]), PICK_WAIT);
    chooseNext("again", "more");
    press(alert, m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["again", "b", "d", "more"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["again", "b", "failed", "d", "more"]), PICK_WAIT);
    fireEvent.click(failedTiles()[0] as HTMLElement);
    const format = await strip(1);
    expect(format.textContent).toContain(m.record_photo_why_format());
    expect(within(format).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.24: a strip of a kept original and an unopenable one says the kept one, and its second try makes that one again alone", async () => {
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
  const alert = await strip(2);
  expect(alert.textContent).toContain(m.record_photo_why_other());
  fails = false;
  press(alert, m.record_photo_retry());
  await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
});

test("record.photo.24: a strip of an unread photo and a kept original makes the original again and opens the chooser for the unread one", async () => {
  let fails = true;
  reduce.next.mockImplementation(async (photo: Blob) => {
    if (fails && (await textOf(photo)) === "c") throw new PhotoUnreadable("worker died", "other");
    return made(photo);
  });
  await startDiary();
  takeUploads();
  const reads = refuseReads(["a"]);
  try {
    pick("a", "b", "c");
    const alert = await strip(2);
    fails = false;
    chooseNext("again");
    press(alert, m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["again", "b", "c"]), PICK_WAIT);
    await waitFor(() => expect(tiles()).toEqual(["again", "b", "c"]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.25: 닫기 leaves the place, and only 지우기 with its question answered takes it away", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  fireEvent.click(failedTiles()[0] as HTMLElement);
  press(await strip(1), m.common_close());
  await stripGone();
  expect(tiles()).toEqual(["a", "failed"]);

  fireEvent.click(failedTiles()[0] as HTMLElement);
  press(await strip(1), m.routine_offplan_erase());
  const question = await screen.findByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: m.common_cancel() }));
  expect(tiles()).toEqual(["a", "failed"]);
  press(await strip(1), m.routine_offplan_erase());
  await user.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: m.rejected_delete(),
    }),
  );
  await waitFor(() => expect(tiles()).toEqual(["a"]), PICK_WAIT);
  await stripGone();
  expect(await rowsInTable("photoSlots")).toEqual([]);
  const resumed = watchResume();
  await openDiary();
  await resumed();
  expect(tiles()).toEqual(["a"]);
});

test("record.photo.22: every picked file is being read before the picking event ends", async () => {
  await startDiary();
  takeUploads();
  const reads = vi.spyOn(FileReader.prototype, "readAsArrayBuffer");
  try {
    pick("a", "b");
    // nothing is awaited here: a read begun later can fail on some devices
    expect(reads.mock.calls.map(([file]) => (file as File).name)).toEqual(["a.jpg", "b.jpg"]);
    await waitFor(() => expect(onServer()).toEqual(["a", "b"]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.25: each failed tile is told apart by where it stands", async () => {
  reducing({ a: "format", c: "size" });
  await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await strip(2);
  await waitFor(() => expect(tiles()).toEqual(["failed", "b", "failed"]), PICK_WAIT);
  expect(failedTiles().map((tile) => tile.getAttribute("aria-label"))).toEqual([
    m.record_photo_not_up_at({ n: 1, total: 3 }),
    m.record_photo_not_up_at({ n: 3, total: 3 }),
  ]);
  // the photo between them is named by its tile too
  expect(screen.getByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeTruthy();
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

const idOfFailed = () => failedTiles()[0]?.closest("li")?.getAttribute("data-tile");

/** One failed place beside `a`, and it is not the place of before. */
const untilNewPlace = (old: string | null | undefined) =>
  waitFor(() => {
    expect(tiles()).toEqual(["a", "failed"]);
    expect(idOfFailed()).not.toBe(old);
  }, PICK_WAIT);

/** The places are read from the store again, and drawn: a row of another day shows when. */
const readPlacesAgain = async () => {
  const store = await openStoreOfApp();
  await store?.photoSlots.add({
    id: "pho_00000000-0000-7000-8000-000000000006",
    day: "2000-01-01",
    order: 1,
    original: false,
    failed: "format",
  });
  // dynamic on purpose, as `openApp`'s are: the module of the open launch
  const { photoSlotRows } = await import("~/shared/outbox/photo-slots.ts");
  await act(() =>
    waitFor(
      () => expect(photoSlotRows.rowsOf(SEED_OWNER).map((row) => row.day)).toContain("2000-01-01"),
      PICK_WAIT,
    ),
  );
};

/** A day with `a` on it and the place of `b`, which was not read; then, with `refused` full, `tag` chosen for that place. */
const chooseForUnread = async (tag: string, refused: ReadonlyArray<string> = ["photoSlots"]) => {
  await startDiary();
  takeUploads();
  pick("a", "b");
  press(await strip(1), m.common_close());
  await stripGone();
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  const old = idOfFailed();
  const full = refuseNew(refused);
  fireEvent.click(failedTiles()[0] as HTMLElement);
  chooseNext(tag);
  press(await strip(1), m.record_photo_retry());
  return { old, full };
};

test("record.photo.22: a new choice whose place the device cannot write does not stand beside the old one, before or after a restart", async () => {
  const reads = refuseReads(["b"]);
  try {
    const { full } = await chooseForUnread("again");
    try {
      await waitFor(() => expect(onServer()).toEqual(["a", "again"]), PICK_WAIT);
      await waitFor(() => expect(tiles()).toEqual(["a", "again"]), PICK_WAIT);
    } finally {
      full.mockRestore();
    }
    const resumed = watchResume();
    await openDiary();
    await resumed();
    await waitFor(() => expect(tiles()).toEqual(["a", "again"]), PICK_WAIT);
    expect(await rowsInTable("photoSlots")).toEqual([]);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.22: a new choice that is not read either, with no place written for it, leaves one place, and the old one after a restart", async () => {
  const reads = refuseReads(["b"]);
  try {
    const { old, full } = await chooseForUnread("b");
    try {
      await untilNewPlace(old);
    } finally {
      full.mockRestore();
    }
    // the old row is still on the device, and a read of it does not put it back beside the new one
    await readPlacesAgain();
    expect(tiles()).toEqual(["a", "failed"]);
    expect(idOfFailed()).not.toBe(old);
    await openDiary();
    await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
    expect(idOfFailed()).toBe(old);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.25: 지우기 on a place the device could not write takes away the one it took over too", async () => {
  const reads = refuseReads(["b"]);
  try {
    const { old, full } = await chooseForUnread("b");
    try {
      await untilNewPlace(old);
      fireEvent.click(failedTiles()[0] as HTMLElement);
      press(await strip(1), m.routine_offplan_erase());
      fireEvent.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: m.rejected_delete(),
        }),
      );
      await waitFor(() => expect(tiles()).toEqual(["a"]), PICK_WAIT);
      await waitFor(async () => expect(await rowsInTable("photoSlots")).toEqual([]), PICK_WAIT);
    } finally {
      full.mockRestore();
    }
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.22: a place chosen for again and again on a full device takes the first one off with the photo that gets on", async () => {
  const reads = refuseReads(["b"]);
  try {
    const { old, full } = await chooseForUnread("b");
    try {
      await untilNewPlace(old);
    } finally {
      full.mockRestore();
    }
    // the second choice, which was never written, is chosen for in its turn
    fireEvent.click(failedTiles()[0] as HTMLElement);
    chooseNext("again");
    press(await strip(1), m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["a", "again"]), PICK_WAIT);
    await waitFor(async () => expect(await rowsInTable("photoSlots")).toEqual([]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});

test("record.photo.22: a second try of an original this page holds takes the place it took over off the device", async () => {
  const reads = refuseReads(["b"]);
  try {
    // neither the new place nor its original is kept: this page holds it, and the old row stays
    const { old, full } = await chooseForUnread("again", ["photoSlots", "photoIntake"]);
    try {
      await untilNewPlace(old);
    } finally {
      full.mockRestore();
    }
    expect(await rowsInTable("photoSlots")).toHaveLength(1);
    fireEvent.click(failedTiles()[0] as HTMLElement);
    press(await strip(1), m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["a", "again"]), PICK_WAIT);
    await waitFor(async () => expect(await rowsInTable("photoSlots")).toEqual([]), PICK_WAIT);
  } finally {
    reads.mockRestore();
  }
});
