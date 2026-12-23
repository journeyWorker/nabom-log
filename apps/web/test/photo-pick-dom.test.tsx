// @vitest-environment jsdom
/**
 * Picking a photo on the day's look back: it is made small on the device and put on the day, and when it cannot be made
 * small or cannot go up the cell beside `사진 & 일기` counts it and the sheet says why and what can be done; a photo that
 * is going up shows how much has gone.
 */
import { fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { addDays, todayOf } from "~/shared/lib/dates.ts";
import { PhotoUnreadable } from "~/shared/lib/image/index.ts";
import { ok } from "../mocks/envelope.ts";
import {
  deviceIsFull,
  deviceReadsAgain,
  mockState,
  goOffline,
  goOnline,
  goTo,
  openApp,
  screen,
  serverBackToMock,
  serverSaysViewerIs,
  serverIs,
  serverTakesTime,
  serverUses,
  settle,
  useApp,
  waitFor,
  waitingWrites,
  within,
} from "./support/dom.tsx";
import { cellSays, diary, openSheet, retryAll } from "./support/photo-order.ts";
import { rowsInTable } from "./support/device-store.ts";
import {
  acceptPhotoUpload,
  chooseOther,
  chooser,
  photoIdIn,
  pickOnDiary,
  picture,
  sheet,
  sheetGone,
} from "./support/photo-pick.ts";
import { slotButton, slotIsEmpty } from "./support/status.ts";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof import("~/shared/lib/image/index.ts")>()),
  reducePhoto: reduce.next,
}));

useApp();

beforeEach(() => reduce.next.mockReset());

/** Closes the sheet as Esc does. */
const leaveSheet = async (open: HTMLElement): Promise<void> => {
  fireEvent.keyDown(open, { key: "Escape" });
  await sheetGone();
};

test("app.photo.03 record.photo-status.40: when the device cannot keep a photo, the cell counts it and the sheet lets the person try again", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("camera.jpg")], deviceIsFull);
  fireEvent.click(await cellSays(1));
  const open = await sheet();
  expect(open.textContent).toContain(m.record_photo_why_storage());
  deviceReadsAgain();
  acceptPhotoUpload();
  fireEvent.click(within(open).getByRole("button", { name: m.record_photo_retry() }));
  await sheetGone();
  await waitFor(() => expect(mockState().record.photos).toHaveLength(1), { timeout: 8000 });
  expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
});

test("app.review.22: a photo that went wrong on the way says why, in words, and the cell's 다시 해보기 makes it again", async () => {
  // The jsdom multipart stub sends only the ID; acknowledge it so the real attach can follow.
  acceptPhotoUpload();
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("the worker failed", "other"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")]);
  fireEvent.click(await cellSays(1));
  const open = await sheet();
  expect(open.textContent).toContain(m.record_photo_why_other());
  await leaveSheet(open);
  // nothing is left turning: the place of the photo says it did not get on
  expect(screen.queryByRole("status", { name: m.record_photo_reducing() })).toBeNull();

  await retryAll();
  expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
  await waitFor(() => expect(mockState().record.photos.map(({ day }) => day)).toEqual([todayOf()]));
});

function refusePickedRead(target: File, refused: () => boolean = () => true) {
  // oxlint-disable-next-line typescript/unbound-method -- Called with the active FileReader as receiver.
  const read = FileReader.prototype.readAsArrayBuffer;
  return vi.spyOn(FileReader.prototype, "readAsArrayBuffer").mockImplementation(function (
    this: FileReader,
    file,
  ) {
    if (file !== target || !refused()) return read.call(this, file);
    Object.defineProperty(this, "error", { value: new DOMException("gone", "NotReadableError") });
    queueMicrotask(() => this.dispatchEvent(new Event("error")));
  });
}

test("app.photo.07: a lost photo selection can be picked again without attaching the other photo twice", async () => {
  const lost = picture("lost.jpg");
  const reads = refusePickedRead(lost);
  reduce.next.mockImplementation(async (photo: Blob) => {
    if (photo === lost) {
      throw new PhotoUnreadable("gone", "other", { stage: "read", errorName: "NotReadableError" });
    }
    return { image: jpeg(), thumbnail: jpeg() };
  });
  try {
    await pickOnDiary([lost, picture("other.jpg")], acceptPhotoUpload);
    // the lost photo's place is the first tile, so the other photo is the second
    expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeTruthy();
    const open = await openSheet();
    expect(open.textContent).toContain(m.record_photo_why_read());
    chooseOther(open, [picture("lost.jpg")]);
    await sheetGone();
    expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
    await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
  } finally {
    reads.mockRestore();
  }
});

test("app.photo.07: later picks still attach when the provider drops the file during the first reduction", async () => {
  const later = picture("later.jpg");
  const reduced = { image: jpeg(), thumbnail: jpeg() };
  let providerDropped = false;
  const reads = refusePickedRead(later, () => providerDropped);
  reduce.next.mockImplementation(async (photo: Blob) => {
    if (photo === later && providerDropped) {
      throw new PhotoUnreadable("gone", "other", { stage: "read", errorName: "NotReadableError" });
    }
    providerDropped = true;
    return reduced;
  });
  try {
    await pickOnDiary([picture("first.jpg"), later], acceptPhotoUpload);
    expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeTruthy();
    await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
  } finally {
    reads.mockRestore();
  }
});

test("app.photo.03 record.photo-status.08: a photo that takes too long is offered another one or 지우기 and no second try, and the photos that are fine go on", async () => {
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("too slow", "size"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("big.jpg"), picture("small.jpg")]);
  const open = await openSheet();
  expect(open.textContent).toContain(m.record_photo_why_size());
  expect(within(open).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  expect(within(open).getByRole("button", { name: m.record_photo_choose_other() })).toBeTruthy();
  expect(within(open).getByRole("button", { name: m.routine_offplan_erase() })).toBeTruthy();
  expect(reduce.next).toHaveBeenCalledTimes(2);
});

test("app.photo.01 app.photo.03: the picker accepts a camera image outside the old MIME allowlist, and the words of its making and going up are on the tile", async () => {
  const reduced = Promise.withResolvers<{ image: Blob; thumbnail: Blob }>();
  reduce.next.mockReturnValueOnce(reduced.promise);
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  // set first: each request takes its time, and then this answers the upload
  acceptPhotoUpload();
  serverTakesTime(1500);
  // chosen as a person does: a file the input does not accept is not taken, and nothing is made small
  await user.upload(chooser(), new File(["camera"], "camera.webp", { type: "image/webp" }));
  expect(await within(diary()).findByText(m.record_photo_reducing())).toBeTruthy();

  reduced.resolve({ image: jpeg(), thumbnail: jpeg() });
  const onTile = within(diary());
  const going = { name: m.record_photo_name_sending({ n: 1 }) };
  const tile = await onTile.findByRole("button", going);
  expect(await within(tile).findByText(new RegExp(m.record_photo_uploading()))).toBeTruthy();
  // once it is up, the picture is named as one to look at
  const up = { name: m.record_photo_open({ n: 1 }) };
  expect(await onTile.findByRole("button", up, { timeout: 15_000 })).toBeTruthy();
  expect(mockState().record.photos).toHaveLength(1);
}, 30_000);

test("with a connection a photo that takes its time going up makes no status in the head, and the head counts it among the photos once its upload has failed", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const answer = Promise.withResolvers<void>();
  serverUses(
    http.post("*/v1/photos", async () => {
      await answer.promise;
      return new HttpResponse("bad gateway", { status: 500 });
    }),
  );
  try {
    await pickOnDiary([picture("a.jpg")]);
    expect(await screen.findAllByText(new RegExp(m.record_photo_uploading()))).not.toHaveLength(0);
    // the two seconds a write may wait before the head says it is not up pass with the photo still on its way
    await settle(2600);
    expect(screen.queryAllByText(new RegExp(m.record_photo_uploading()))).not.toHaveLength(0);
    slotIsEmpty();
  } finally {
    answer.resolve();
  }
  await cellSays(1);
  await slotButton(m.sync_photo_failed({ count: 1 }));
}, 30_000);

test("app.photo.08: all selected photos reach the server before the first response", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const started = new Set<string>();
  const release = Promise.withResolvers<void>();
  try {
    await pickOnDiary([picture("a.jpg"), picture("b.jpg"), picture("c.jpg")], () => {
      serverUses(
        http.post("*/v1/photos", async ({ request }) => {
          const body = await request.text();
          const id = photoIdIn(body);
          if (
            id === undefined ||
            !body.includes('name="image"; filename="image.jpg"') ||
            !body.includes('name="thumbnail"; filename="thumbnail.jpg"')
          )
            return HttpResponse.error();
          started.add(id);
          await release.promise;
          mockState().record.uploads.push(id);
          return ok({ id });
        }),
      );
    });
    await waitFor(() => expect(started.size).toBe(3));
  } finally {
    release.resolve();
  }
  await waitFor(() =>
    expect(mockState().record.photos.map(({ day }) => day)).toEqual([
      todayOf(),
      todayOf(),
      todayOf(),
    ]),
  );
});

test("app.photo.03 app.photo.09: a photo the server could not take says why, leaves its peers attached, and only it is sent again", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const takes: string[] = [];
  let failed: string | undefined;
  let canRetry = false;
  await pickOnDiary([picture("a.jpg"), picture("b.jpg"), picture("c.jpg")], () => {
    serverUses(
      http.post("*/v1/photos", async ({ request }) => {
        const id = photoIdIn(await request.text());
        if (id === undefined) return HttpResponse.error();
        failed ??= id;
        if (id === failed && !canRetry) return new HttpResponse("bad gateway", { status: 500 });
        takes.push(id);
        mockState().record.uploads.push(id);
        return ok({ id });
      }),
    );
  });
  fireEvent.click(await cellSays(1));
  const open = await sheet();
  expect(open.textContent).toContain(m.record_photo_why_upload());
  await leaveSheet(open);
  await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
  canRetry = true;
  await retryAll();
  await waitFor(() => expect(mockState().record.photos).toHaveLength(3));
  expect(takes).toHaveLength(3);
  expect(takes.at(-1)).toBe(failed);
});

test("app.photo.10: reopening the app restores waiting photos only for the account that picked them", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const url = `/day/${todayOf()}/review`;
  await pickOnDiary([picture("a.jpg"), picture("b.jpg")], goOffline);
  await screen.findByRole("button", { name: m.record_photo_open({ n: 2 }) });
  expect(mockState().record.uploads).toEqual([]);
  expect(await waitingWrites()).toHaveLength(2);

  serverSaysViewerIs({ id: "usr_other", name: "봄이" });
  const other = await openApp(url);
  await toReviewStep(other.user, "diary");
  expect(screen.queryByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeNull();
  goOnline();
  const { openStoreOf } = await import("~/shared/outbox/index.ts");
  await waitFor(() => expect(openStoreOf("usr_other")).toBeDefined());
  // the photos alone: what the other account did on its own look back is its own to send
  const photosWaiting = async () =>
    (await waitingWrites()).filter((row) => row.operation === "photos.attach");
  expect(await photosWaiting()).toHaveLength(2);
  expect(mockState().record.uploads).toEqual([]);

  goOffline();
  serverBackToMock();
  acceptPhotoUpload();
  const own = await openApp(url);
  await toReviewStep(own.user, "diary");
  await screen.findByRole("button", { name: m.record_photo_open({ n: 2 }) });
  goOnline();
  await waitFor(() =>
    expect(mockState().record.photos.map(({ day }) => day)).toEqual([todayOf(), todayOf()]),
  );
  expect(mockState().record.uploads).toHaveLength(2);
});

test("app.photo.11: changing days right after the pick keeps all four on the original day", async () => {
  const day = todayOf();
  const otherDay = addDays(day, -1);
  const reduction = Promise.withResolvers<{ image: Blob; thumbnail: Blob }>();
  reduce.next.mockReturnValue(reduction.promise);
  await pickOnDiary(
    [picture("a.jpg"), picture("b.jpg"), picture("c.jpg"), picture("d.jpg")],
    acceptPhotoUpload,
  );
  try {
    await goTo(`/day/${otherDay}/review`);
  } finally {
    reduction.resolve({ image: jpeg(), thumbnail: jpeg() });
  }
  await waitFor(() =>
    expect(mockState().record.photos.map((photo) => photo.day)).toEqual([day, day, day, day]),
  );
  expect(new Set(mockState().record.uploads).size).toBe(4);
});

test("app.photo.12 record.photo-status.18: a failure after leaving the day is counted by the head, with no toast, and the other photo still attaches to the pick day", async () => {
  const day = todayOf();
  const corrupt = Promise.withResolvers<{ image: Blob; thumbnail: Blob }>();
  reduce.next
    .mockReturnValueOnce(corrupt.promise)
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("corrupt.jpg"), picture("camera.jpg")], acceptPhotoUpload);
  await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(2));
  try {
    await goTo(`/day/${addDays(day, -1)}/review`);
  } finally {
    corrupt.reject(new PhotoUnreadable("cannot open", "format"));
  }
  await slotButton(m.sync_photo_failed({ count: 1 }));
  expect(screen.queryByText(m.record_photo_reduce_failed({ count: 1 }))).toBeNull();
  await waitFor(() => expect(mockState().record.photos.map((photo) => photo.day)).toEqual([day]));
  expect(await rowsInTable("photoIntake")).toEqual([]);
});

test("app.photo.10: restarting mid-reduction restores the originals from the device", async () => {
  const day = todayOf();
  const began = Promise.withResolvers<void>();
  const reduced = { image: jpeg(), thumbnail: jpeg() };
  reduce.next
    .mockImplementationOnce(
      (_file, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
          began.resolve();
        }),
    )
    .mockResolvedValue(reduced);
  await pickOnDiary([picture("a.jpg"), picture("b.jpg")], goOffline);
  await began.promise;
  expect(await rowsInTable("photoIntake")).toHaveLength(2);

  acceptPhotoUpload();
  await openApp("/day");
  goOnline();
  await waitFor(() =>
    expect(mockState().record.photos.map((photo) => photo.day)).toEqual([day, day]),
  );
  expect(await rowsInTable("photoIntake")).toEqual([]);
});
