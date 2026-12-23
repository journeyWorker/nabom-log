/**
 * What the tests of a day's picked order and places share: files told apart by their bytes, the server that takes them,
 * and the diary's grid as a person sees it.
 */
import { byPlace } from "@nabom/domain";
import { act, fireEvent } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, vi, type Mock } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { PhotoUnreadable, type UnreadableWhy } from "~/shared/lib/image/index.ts";
import { ok } from "../../mocks/envelope.ts";
import type { MockState } from "../../mocks/types.ts";
import {
  mockState,
  openApp,
  screen,
  serverIs,
  serverUses,
  waitFor,
  waitingWrites,
  within,
} from "./dom.tsx";
import { rowsInTable, SEED_OWNER } from "./device-store.ts";
import { installLocks, removeLocks } from "./locks.ts";
import { chooseOther, chooser, photoIdIn, sheet } from "./photo-pick.ts";
import { jpeg } from "./photos.ts";
import { toReviewStep } from "./review.ts";

/**
 * The wait for what a pick comes to: a read, the store's transactions, the reducer and the upload, with the app read
 * anew for each launch, take more than the 5 s `dom-env.ts` gives a wait on a starved machine.
 */
export const PICK_WAIT = { timeout: 15_000 };

export const URL_OF_DAY = `/day/${todayOf()}/review`;

/* the open launch's own store: `openApp` reads the modules anew, so a static import would be another copy of them */
export const openStoreOfApp = async () =>
  (await import("~/shared/outbox/index.ts")).openStoreOf(SEED_OWNER);

/**
 * Says when the resume of `owner` that begins after this call has ended (it ends with the reducer's turn): that something
 * did not happen is only known then. A page with no Web Locks is given them until then.
 */
export const watchResume = (owner: string = SEED_OWNER) => {
  const mine = !("locks" in navigator);
  if (mine) installLocks();
  const asked = vi.spyOn(navigator.locks, "request");
  return async (): Promise<void> => {
    const turn = () => asked.mock.calls.findIndex(([name]) => name === `nabom-photos:${owner}`);
    await waitFor(() => expect(turn()).not.toBe(-1), PICK_WAIT);
    await act(async () => {
      await asked.mock.results[turn()]?.value;
    });
    asked.mockRestore();
    if (mine) removeLocks();
  };
};

/* every file is its tag, and stays its tag when made small, so a photo can be told from another wherever it got to */
export const textOf = async (file: Blob): Promise<string> =>
  new TextDecoder().decode(await file.arrayBuffer());
const shot = (tag: string): File => new File([tag], `${tag}.jpg`, { type: "image/jpeg" });
export const made = async (photo: Blob) => ({
  image: new Blob([await textOf(photo)], { type: "image/jpeg" }),
  thumbnail: jpeg(),
});

/** What making small does, on the test's mock of it: the photos tagged in `failing` cannot be made small, each the way it says. */
export const reducingOn =
  (reduce: Mock) =>
  (failing: Record<string, UnreadableWhy> = {}): void => {
    reduce.mockImplementation(async (photo: Blob) => {
      const why = failing[await textOf(photo)];
      if (why !== undefined) throw new PhotoUnreadable("cannot make it small", why);
      return made(photo);
    });
  };

/** What was written has gone and is in the reads, and the screen has drawn what it heard. */
export const readsLanded = async (): Promise<void> => {
  // dynamic on purpose, as `openApp`'s are: the modules of the open launch
  const { queryClient } = await import("~/app/query-client.ts");
  const { appliedRows } = await import("~/shared/outbox/index.ts");
  await waitFor(async () => {
    expect(await waitingWrites()).toEqual([]);
    expect(appliedRows()).toEqual([]);
    expect(queryClient.isFetching()).toBe(0);
  }, PICK_WAIT);
  await act(async () => undefined);
};

/** The device cannot read the files tagged in `tags` (the picker lost them), or, with `never`, does not finish reading them. */
export const refuseReads = (tags: ReadonlyArray<string>, never = false) => {
  // oxlint-disable-next-line typescript/unbound-method -- Called with the active FileReader as receiver.
  const read = FileReader.prototype.readAsArrayBuffer;
  return vi.spyOn(FileReader.prototype, "readAsArrayBuffer").mockImplementation(function (
    this: FileReader,
    file,
  ) {
    const name = file instanceof File ? file.name.replace(".jpg", "") : "";
    if (!tags.includes(name)) return read.call(this, file);
    if (never) return;
    Object.defineProperty(this, "error", { value: new DOMException("gone", "NotReadableError") });
    queueMicrotask(() => this.dispatchEvent(new Event("error")));
  });
};

/** Which file each photo id is of. */
export const tagOfId = new Map<string, string>();

/** The server takes the uploads, but not those of the tags `down` holds now. */
export const takeUploads = (down: ReadonlySet<string> = new Set()) =>
  serverUses(
    http.post("*/v1/photos", async ({ request }) => {
      const id = photoIdIn(await request.text());
      if (id === undefined) return HttpResponse.error();
      const rows = (await rowsInTable("photos")) as ReadonlyArray<{
        id: string;
        image: { data: ArrayBuffer };
      }>;
      const row = rows.find((each) => each.id === id);
      if (row === undefined) return HttpResponse.error();
      const tag = new TextDecoder().decode(row.image.data);
      tagOfId.set(id, tag);
      if (down.has(tag)) return new HttpResponse("bad gateway", { status: 500 });
      mockState().record.uploads.push(id);
      return ok({ id });
    }),
  );

/** The tags of the day's photos as the server orders them. */
export const onServer = () =>
  mockState()
    .record.photos.filter((photo) => photo.day === todayOf())
    .toSorted(byPlace)
    .map((photo) => tagOfId.get(photo.id) ?? photo.id);

export const diary = () => screen.getByRole("region", { name: m.record_section_diary() });

/** The tiles of the diary's grid as a person sees them, `사진 추가` left out. */
export const tiles = (): string[] => {
  const grid = diary().querySelector("ul:not([inert] *)");
  // a tile that is fading out is not seen as one
  return [...(grid?.querySelectorAll(":scope > li:not([inert])") ?? [])]
    .slice(0, -1)
    .map((tile) => {
      if (tile.querySelector("[data-slot=photo-place]") !== null) return "turning";
      const image = tile.querySelector("img");
      // one that was never made small has no picture
      if (image === null && tile.querySelector("[data-mark=failed]") !== null) return "failed";
      const src = image?.getAttribute("src") ?? "";
      const id = /photos\/(pho_[^/]+)\//.exec(src)?.[1];
      return id === undefined ? "photo" : (tagOfId.get(id) ?? "photo");
    });
};

export const openDiary = async () => {
  const { user } = await openApp(URL_OF_DAY);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  return user;
};
export const startDiary = async (seed?: (state: MockState) => void) => {
  serverIs({ empty: true, ...(seed === undefined ? {} : { seed }) });
  return openDiary();
};

export const pick = (...tags: ReadonlyArray<string>) =>
  fireEvent.change(chooser(), { target: { files: tags.map(shot) } });

/* a failed tile's name is where it stands and that it did not get on */
export const failedTiles = () =>
  within(diary()).queryAllByRole("button", {
    name: (name) => name === m.record_photo_name_failed({ n: Number.parseInt(name, 10) }),
  });

/** Presses the failed tile `at` (from 0), and gives its sheet. */
export const openSheet = async (at = 0): Promise<HTMLElement> => {
  await waitFor(() => expect(failedTiles().length).toBeGreaterThan(at), PICK_WAIT);
  fireEvent.click(failedTiles()[at] as HTMLElement);
  return sheet();
};

/** The press of the cell beside `사진 & 일기` that says `count` photos did not get on. */
export const cellSays = (count: number): Promise<HTMLElement> =>
  within(diary()).findByRole("button", { name: m.record_photo_status_name({ count }) }, PICK_WAIT);

/** `다시 해보기` of the cell: every photo of the day another try may help. */
export const retryAll = async (): Promise<void> => {
  fireEvent.click(
    await within(diary()).findByRole("button", { name: m.record_photo_retry() }, PICK_WAIT),
  );
};

export const press = (within_: HTMLElement, name: string) =>
  fireEvent.click(within(within_).getByRole("button", { name }));

/** `다른 사진 고르기` of the open sheet, with the files tagged `tags`. */
export const chooseFor = (open: HTMLElement, ...tags: ReadonlyArray<string>) =>
  chooseOther(open, tags.map(shot));
