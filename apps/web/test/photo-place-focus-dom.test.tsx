// @vitest-environment jsdom
/**
 * Where the focus goes from the sheet of a failed place, and which turning place takes the `n/m` of a pick.
 */
import type { UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { screen, useApp, waitFor, within } from "./support/dom.tsx";
import { rowsInTable } from "./support/device-store.ts";
import { sheetGone } from "./support/photo-pick.ts";
import {
  chooseFor,
  diary,
  failedTiles,
  made,
  openDiary,
  openSheet,
  pick,
  reducingOn,
  refuseReads,
  startDiary,
  tagOfId,
  takeUploads,
  textOf,
  tiles,
  PICK_WAIT,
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

/** The list item of the diary's grid at `index`. */
const item = (index: number): HTMLElement =>
  diary().querySelectorAll("ul:not([inert] *) > li:not([inert])")[index] as HTMLElement;

const addPhoto = (): HTMLElement =>
  within(diary()).getByRole("button", { name: m.record_photo_add() });

/** Opens the sheet of the first failed place and presses the button named `name` on it. */
const onSheetOfPlace = async (user: UserEvent, name: string): Promise<void> => {
  const open = await openSheet();
  await user.click(within(open).getByRole("button", { name }));
};

const erasePlace = async (user: UserEvent): Promise<void> => {
  await onSheetOfPlace(user, m.routine_offplan_erase());
  const question = await screen.findByRole("alertdialog");
  await user.click(within(question).getByRole("button", { name: m.routine_offplan_erase() }));
  await sheetGone();
};

test("record.photo-status.25: closing the sheet gives the focus to the place, and 지우기 of the last tile gives it to the one before", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  await user.click(failedTiles()[0] as HTMLElement);
  await user.keyboard("{Escape}");
  await sheetGone();
  await waitFor(() => expect(document.activeElement).toBe(failedTiles()[0]), PICK_WAIT);
  await erasePlace(user);
  await waitFor(() => expect(tiles()).toEqual(["a"]), PICK_WAIT);
  // `사진 추가` stands after the last tile: it is what is beside the erased one
  await waitFor(() => expect(document.activeElement).toBe(addPhoto()), PICK_WAIT);
});

test("record.photo-status.25: 다시 해보기 on the sheet keeps the focus on the photo's tile, also when the photo stands in it", async () => {
  let fails = true;
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "b") {
      if (fails) throw new PhotoUnreadable("worker died", "other");
      await slow.promise;
    }
    return made(photo);
  });
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
  fails = false;
  await onSheetOfPlace(user, m.record_photo_retry());
  await sheetGone();
  await waitFor(() => expect(tiles()).toEqual(["a", "turning", "c"]), PICK_WAIT);
  await waitFor(() => expect(document.activeElement).toBe(item(1)), PICK_WAIT);
  slow.resolve();
  await waitFor(() => expect(tiles()).toEqual(["a", "b", "c"]), PICK_WAIT);
  expect(document.activeElement).toBe(item(1));
});

test("record.photo-status.25: another photo chosen on the sheet takes the focus with it into the same place", async () => {
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "again") await slow.promise;
    return made(photo);
  });
  await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    chooseFor(await openSheet(), "again");
    await sheetGone();
    await waitFor(() => expect(tiles()).toEqual(["a", "turning", "c"]), PICK_WAIT);
    await waitFor(() => expect(document.activeElement).toBe(item(1)), PICK_WAIT);
    slow.resolve();
    await waitFor(() => expect(tiles()).toEqual(["a", "again", "c"]), PICK_WAIT);
    expect(document.activeElement).toBe(item(1));
  } finally {
    reads.mockRestore();
  }
});

test("record.photo-status.25: 지우기 gives the focus to the tile after the erased one, passing over one that is fading out", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c", "d");
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c", "d"]), PICK_WAIT);
  // as `MotionRow` marks a row on its way out: it can take no focus in a browser
  item(2).setAttribute("inert", "");
  await erasePlace(user);
  await waitFor(
    () =>
      expect(document.activeElement).toBe(
        diary().querySelector("ul:not([inert] *) > li:not([inert]):nth-child(3) button"),
      ),
    PICK_WAIT,
  );
});

test("the n/m of a pick is on its own first turning place, not on one made again after a restart", async () => {
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    const tag = await textOf(photo);
    if (tag === "old") await new Promise(() => undefined);
    if (tag === "c") await slow.promise;
    return made(photo);
  });
  await startDiary();
  takeUploads();
  pick("old");
  await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(1), PICK_WAIT);
  await openDiary();
  takeUploads();
  await waitFor(() => expect(tiles()).toEqual(["turning"]), PICK_WAIT);
  pick("c", "d");
  await waitFor(() => expect(tiles()).toEqual(["turning", "turning", "turning"]), PICK_WAIT);
  const progress = m.record_photo_progress({ done: 1, total: 2 });
  expect(item(1).textContent).toContain(progress);
  expect(item(0).textContent).not.toContain(progress);
  slow.resolve();
  await waitFor(() => expect(tiles()).toEqual(["turning", "c", "d"]), PICK_WAIT);
  // nothing of the pick turns any more, so no place takes its count
  expect(item(0).textContent).not.toContain(m.record_photo_progress({ done: 2, total: 2 }));
});
