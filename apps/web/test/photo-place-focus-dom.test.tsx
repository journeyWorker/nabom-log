// @vitest-environment jsdom
/**
 * Where the focus goes from the strip of a failed place, and which turning place takes the `n/m` of a pick.
 */
import type { UserEvent } from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import { screen, useApp, waitFor, within } from "./support/dom.tsx";
import { rowsInTable } from "./support/device-store.ts";
import { stripGone } from "./support/photo-pick.ts";
import {
  diary,
  failedTiles,
  made,
  openDiary,
  pick,
  reducingOn,
  refuseReads,
  startDiary,
  strip,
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

/** Presses the failed place, and then the button named `name` on its strip. */
const onStripOfPlace = async (user: UserEvent, name: string): Promise<void> => {
  await user.click(failedTiles()[0] as HTMLElement);
  await user.click(within(await strip(1)).getByRole("button", { name }));
};

const erasePlace = async (user: UserEvent): Promise<void> => {
  await onStripOfPlace(user, m.routine_offplan_erase());
  const question = await screen.findByRole("alertdialog");
  // Radix says so on the card as it hands the focus on, a turn after the card has left
  const handedOn = Promise.withResolvers<void>();
  question.addEventListener("focusScope.autoFocusOnUnmount", () => handedOn.resolve(), {
    once: true,
  });
  await user.click(within(question).getByRole("button", { name: m.rejected_delete() }));
  await handedOn.promise;
};

test("닫기 on the strip of a place gives the focus to the place", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  await onStripOfPlace(user, m.common_close());
  await stripGone();
  expect(document.activeElement).toBe(failedTiles()[0]);
});

test("다시 해보기 that sets the place turning keeps the focus on its tile, also when the photo stands in it", async () => {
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
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
  fails = false;
  await onStripOfPlace(user, m.record_photo_retry());
  await waitFor(() => expect(tiles()).toEqual(["a", "turning", "c"]), PICK_WAIT);
  await stripGone();
  expect(document.activeElement).toBe(item(1));
  slow.resolve();
  await waitFor(() => expect(tiles()).toEqual(["a", "b", "c"]), PICK_WAIT);
  expect(document.activeElement).toBe(item(1));
});

test("다시 해보기 that opens the chooser leaves the focus on the place, and then on the one that takes its place", async () => {
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "again") await slow.promise;
    return made(photo);
  });
  const user = await startDiary();
  takeUploads();
  const reads = refuseReads(["b"]);
  try {
    pick("a", "b", "c");
    await strip(1);
    await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
    await onStripOfPlace(user, m.record_photo_retry());
    await stripGone();
    // nothing is chosen yet, and may never be
    expect(document.activeElement).toBe(failedTiles()[0]);
    pick("again");
    await waitFor(() => expect(tiles()).toEqual(["a", "turning", "c"]), PICK_WAIT);
    expect(document.activeElement).toBe(item(1));
    slow.resolve();
    await waitFor(() => expect(tiles()).toEqual(["a", "again", "c"]), PICK_WAIT);
    expect(document.activeElement).toBe(item(1));
  } finally {
    reads.mockRestore();
  }
});

test("지우기 gives the focus to the tile after the erased one", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
  await erasePlace(user);
  await waitFor(() => expect(tiles()).toEqual(["a", "c"]), PICK_WAIT);
  await stripGone();
  expect(document.activeElement).toBe(item(1).querySelector("button"));
});

test("지우기 passes over a next tile that is fading out", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed", "c"]), PICK_WAIT);
  // as `MotionRow` marks a row on its way out: it can take no focus in a browser
  item(2).setAttribute("inert", "");
  await erasePlace(user);
  await stripGone();
  await waitFor(
    () =>
      expect(document.activeElement).toBe(
        within(diary()).getByRole("button", { name: m.record_photo_add() }),
      ),
    PICK_WAIT,
  );
});

test("지우기 of the last tile gives the focus to 사진 추가", async () => {
  reducing({ b: "size" });
  const user = await startDiary();
  takeUploads();
  pick("a", "b");
  await strip(1);
  await waitFor(() => expect(tiles()).toEqual(["a", "failed"]), PICK_WAIT);
  await erasePlace(user);
  await waitFor(() => expect(tiles()).toEqual(["a"]), PICK_WAIT);
  await stripGone();
  expect(document.activeElement).toBe(
    within(diary()).getByRole("button", { name: m.record_photo_add() }),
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
