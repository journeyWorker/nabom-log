// @vitest-environment jsdom
/**
 * Picking a photo on the day's look back: it is made small on the device and put on the day, and when it cannot be made
 * small the person is told why and can try again; a photo that is going up shows how much has gone.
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
import { rowsInTable } from "./support/device-store.ts";
import { slotButton, slotIsEmpty } from "./support/status.ts";
import { jpeg } from "./support/photos.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof import("~/shared/lib/image/index.ts")>()),
  reducePhoto: reduce.next,
}));

useApp();

/** The strip that says a photo did not get on (the status line of the head, which is also an alert to a reader, is another thing). */
const stripGone = (): Promise<void> =>
  waitFor(() => expect(document.querySelector("[data-slot=alert]")).toBeNull(), { timeout: 5000 });

const picture = (name: string): File =>
  new File([new Uint8Array(1000)], name, { type: "image/jpeg" });

// This DOM suite only needs the ID. Browser and API suites exercise the multipart JPEG payloads and hashes.
const photoIdIn = (body: string): string | undefined =>
  /name="id"\r\n\r\n([^\r\n]+)/.exec(body)?.[1];

const acceptPhotoUpload = () =>
  serverUses(
    http.post("*/v1/photos", async ({ request }) => {
      const id = photoIdIn(await request.text());
      if (id === undefined) return HttpResponse.error();
      mockState().record.uploads.push(id);
      return ok({ id });
    }),
  );

/** Use the input of the visible diary action, rather than one on the day beneath the look back. */
const chooser = (): HTMLInputElement =>
  within(screen.getByRole("region", { name: m.record_section_diary() })).getByRole("button", {
    name: m.record_photo_add(),
  }).nextElementSibling as HTMLInputElement;

const pickOnDiary = async (
  files: ReadonlyArray<File>,
  beforePick: () => void = () => undefined,
) => {
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  beforePick();
  fireEvent.change(chooser(), { target: { files } });
};

beforeEach(() => reduce.next.mockReset());

test("app.photo.01: the picker accepts a camera image outside the old MIME allowlist", async () => {
  reduce.next.mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  serverIs({ empty: true });
  const { user } = await openApp(`/day/${todayOf()}/review`);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  await user.upload(chooser(), new File(["camera"], "camera.webp", { type: "image/webp" }));
  expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
});

test("app.photo.03: when the device cannot keep a photo, the row says so and lets the person retry", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("camera.jpg")], deviceIsFull);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_reduce_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_storage());
  deviceReadsAgain();
  fireEvent.click(within(alert).getByRole("button", { name: m.record_photo_retry() }));
  expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
});

test("app.review.22: a photo that went wrong on the way says why, in words, and 다시 해보기 makes it again", async () => {
  // The jsdom multipart stub sends only the ID; acknowledge it so the real attach can follow.
  acceptPhotoUpload();
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("the worker failed", "other"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")]);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_reduce_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_other());
  // nothing is left turning: the place of the photo is gone with the failure
  expect(screen.queryByRole("status", { name: m.record_photo_reducing() })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: m.record_photo_retry() }));
  await stripGone();
  expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();
  await waitFor(() => expect(mockState().record.photos.map(({ day }) => day)).toEqual([todayOf()]));
});

test("app.photo.03: a photo this device cannot open has 닫기 and no 다시 해보기: the same photo would come out the same", async () => {
  reduce.next.mockRejectedValueOnce(new PhotoUnreadable("cannot open", "format"));
  await pickOnDiary([picture("a.heic")]);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_why_format());
  expect(within(alert).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  fireEvent.click(within(alert).getByRole("button", { name: m.common_close() }));
  await stripGone();
  expect(reduce.next).toHaveBeenCalledTimes(1);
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
    const alert = (await screen.findByText(m.record_photo_reduce_failed({ count: 1 }))).closest(
      "[role=alert]",
    ) as HTMLElement;
    expect(alert.textContent).toContain(m.record_photo_why_read());
    expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 1 }) })).toBeTruthy();

    const input = chooser();
    input.addEventListener(
      "click",
      () => fireEvent.change(input, { target: { files: [picture("lost.jpg")] } }),
      { once: true },
    );
    fireEvent.click(within(alert).getByRole("button", { name: m.record_photo_retry() }));
    await stripGone();
    expect(await screen.findByRole("button", { name: m.record_photo_open({ n: 2 }) })).toBeTruthy();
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

test("app.photo.03: a photo that takes too long says so with 닫기 alone, and the photos that are fine go on", async () => {
  reduce.next
    .mockRejectedValueOnce(new PhotoUnreadable("too slow", "size"))
    .mockResolvedValueOnce({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("big.jpg"), picture("small.jpg")]);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(m.record_photo_reduce_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_size());
  expect(within(alert).queryByRole("button", { name: m.record_photo_retry() })).toBeNull();
  expect(reduce.next).toHaveBeenCalledTimes(2);
});

test("app.photo.03: a photo that the server could not take says so, with 다시 해보기, and it goes up when the server can", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  // the server of a proxy that fails the upload with a page of its own, as it does when it is down
  serverUses(http.post("*/v1/photos", () => new HttpResponse("bad gateway", { status: 500 })));
  await pickOnDiary([picture("a.jpg")]);
  const alert = await screen.findByRole("alert", {}, { timeout: 5000 });
  expect(alert.textContent).toContain(m.record_photo_upload_failed({ count: 1 }));
  expect(alert.textContent).toContain(m.record_photo_why_upload());

  // the server can take it now: the words are gone and the photo is on the day, not waiting
  serverUses(http.post("*/v1/photos", () => ok({})));
  fireEvent.click(screen.getByRole("button", { name: m.record_photo_retry() }));
  await stripGone();
  await waitFor(
    () => expect(screen.queryByRole("status", { name: m.record_photo_uploading() })).toBeNull(),
    { timeout: 5000 },
  );
});

test("app.photo.03: while a photo is made small and while it goes up, the words are on the tile, not only for a reader", async () => {
  const reduced = Promise.withResolvers<{ image: Blob; thumbnail: Blob }>();
  reduce.next.mockReturnValueOnce(reduced.promise);
  await pickOnDiary([picture("a.jpg")], () => serverTakesTime(1500));
  expect(await screen.findByText(m.record_photo_reducing())).toBeTruthy();

  reduced.resolve({ image: jpeg(), thumbnail: jpeg() });
  expect(await screen.findByText(new RegExp(m.record_photo_uploading()))).toBeTruthy();
});

test("with a connection a photo that takes its time going up makes no status in the head, and one whose upload failed does", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], () => serverTakesTime(3000));
  expect(await screen.findByText(new RegExp(m.record_photo_uploading()))).toBeTruthy();
  // the two seconds a write may wait before the head says it is not up pass with the photo still on its way
  await settle(2600);
  expect(screen.queryByText(new RegExp(m.record_photo_uploading()))).not.toBeNull();
  slotIsEmpty();
}, 30_000);

test("the head counts a photo once its upload has failed", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  serverUses(http.post("*/v1/photos", () => new HttpResponse("bad gateway", { status: 500 })));
  await pickOnDiary([picture("a.jpg")]);
  await screen.findByText(
    m.record_photo_upload_failed({ count: 1 }),
    { exact: false },
    { timeout: 5000 },
  );
  await slotButton(m.sync_pending({ count: 1 }));
});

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

/** What the tile of each photo that has not gone up says now, in their order. */
const tileWords = (): ReadonlyArray<string | null> =>
  [...document.querySelectorAll("[data-slot=photo-sending] [data-fade-active]")].map(
    (face) => face.textContent,
  );

test("app.photo.09: a failed photo leaves its peers attached and only it is sent again", async () => {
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
  const alert = await screen.findByText(m.record_photo_upload_failed({ count: 1 }));
  await waitFor(() => expect(mockState().record.photos).toHaveLength(2));
  canRetry = true;
  fireEvent.click(
    within(alert.closest("[role=alert]") as HTMLElement).getByRole("button", {
      name: m.record_photo_retry(),
    }),
  );
  await waitFor(() => expect(mockState().record.photos).toHaveLength(3));
  expect(takes).toHaveLength(3);
  expect(takes.at(-1)).toBe(failed);
});

test("app.photo.09: a photo that failed says on its tile that it did not go up while the one beside it is still going up", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  const release = Promise.withResolvers<void>();
  let failed: string | undefined;
  try {
    await pickOnDiary([picture("a.jpg"), picture("b.jpg")], () => {
      serverUses(
        http.post("*/v1/photos", async ({ request }) => {
          const id = photoIdIn(await request.text());
          failed ??= id;
          if (id === failed) return new HttpResponse("bad gateway", { status: 500 });
          await release.promise;
          return ok({ id });
        }),
      );
    });
    // each tile's own words now, not those of a face that is leaving
    await waitFor(() =>
      expect(tileWords()).toEqual([
        m.record_photo_not_up(),
        expect.stringContaining(m.record_photo_uploading()),
      ]),
    );
  } finally {
    release.resolve();
  }
});

test("app.photo.09: a photo whose files went up and whose attach did not says so, and does not go on turning", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], () => {
    acceptPhotoUpload();
    serverUses(
      http.post("*/v1/photos/:id/attach", () => new HttpResponse("bad gateway", { status: 500 })),
    );
  });
  expect(await screen.findByText(m.record_photo_upload_failed({ count: 1 }))).toBeTruthy();
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_not_up()]));
});

test("app.photo.10: with no connection a waiting photo stands still and says it goes up when there is one", async () => {
  reduce.next.mockResolvedValue({ image: jpeg(), thumbnail: jpeg() });
  await pickOnDiary([picture("a.jpg")], goOffline);
  await waitFor(() => expect(tileWords()).toEqual([m.record_photo_goes_later()]));
  expect(screen.queryByRole("status", { name: m.record_photo_uploading() })).toBeNull();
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
  expect(await waitingWrites()).toHaveLength(2);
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

test.each([0, 500, 1000])(
  "app.photo.11: changing days %i ms after the pick keeps all four on the original day",
  async (delay) => {
    const day = todayOf();
    const otherDay = addDays(day, -1);
    const reduction = Promise.withResolvers<{ image: Blob; thumbnail: Blob }>();
    reduce.next.mockReturnValue(reduction.promise);
    await pickOnDiary(
      [picture("a.jpg"), picture("b.jpg"), picture("c.jpg"), picture("d.jpg")],
      acceptPhotoUpload,
    );
    if (delay > 0) await settle(delay);
    try {
      await goTo(`/day/${otherDay}/review`);
    } finally {
      reduction.resolve({ image: jpeg(), thumbnail: jpeg() });
    }
    await waitFor(() =>
      expect(mockState().record.photos.map((photo) => photo.day)).toEqual([day, day, day, day]),
    );
    expect(new Set(mockState().record.uploads).size).toBe(4);
  },
);

test("app.photo.12: a failure after leaving is announced and the other photo still attaches to the pick day", async () => {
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
  expect(await screen.findByText(m.record_photo_reduce_failed({ count: 1 }))).toBeTruthy();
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
