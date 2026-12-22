// @vitest-environment jsdom
/**
 * The photos of a day stand in the order they were picked, whatever the uploads do, the device's clock and a device that
 * cannot write the places down.
 */
import { act } from "@testing-library/react";
import { beforeEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import type { NabomDb } from "~/shared/outbox/db.ts";
import type * as ImageModule from "~/shared/lib/image/index.ts";
import type * as TelemetryModule from "~/shared/telemetry/index.ts";
import {
  goOffline,
  goOnline,
  goTo,
  screen,
  useApp,
  waitFor,
  waitingWrites,
} from "./support/dom.tsx";
import { rowsInTable, SEED_OWNER } from "./support/device-store.ts";
import { watchPlace } from "./support/flicker.ts";
import {
  diary,
  made,
  onServer,
  openDiary,
  pick,
  press,
  reducingOn,
  startDiary,
  tagOfId,
  takeUploads,
  textOf,
  tiles,
  uploadStrip,
  URL_OF_DAY,
  PICK_WAIT,
} from "./support/photo-order.ts";
import { toReviewStep } from "./support/review.ts";

const reduce = vi.hoisted(() => ({ next: vi.fn() }));
vi.mock("~/shared/lib/image/index.ts", async (original) => ({
  ...(await original<typeof ImageModule>()),
  reducePhoto: reduce.next,
}));
const told = vi.hoisted(() => ({ device: vi.fn() }));
vi.mock("~/shared/telemetry/index.ts", async (original) => ({
  ...(await original<typeof TelemetryModule>()),
  reportDeviceWriteFailure: told.device,
}));

useApp();

const reducing = reducingOn(reduce.next);

beforeEach(() => {
  reduce.next.mockReset();
  told.device.mockReset();
  tagOfId.clear();
  reducing();
});

test("record.photo.15: five photos whose second upload fails once are on the day in the picked order after it is sent again", async () => {
  await startDiary();
  const down = new Set(["b"]);
  takeUploads(down);
  pick("a", "b", "c", "d", "e");
  // the others are on the day once the second has failed: each end is waited for by itself
  await waitFor(() => expect(onServer()).toEqual(["a", "c", "d", "e"]), PICK_WAIT);
  const failed = await uploadStrip();
  down.clear();
  press(failed, m.record_photo_retry());
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "c", "d", "e"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["a", "b", "c", "d", "e"]), PICK_WAIT);
});

test("record.photo.16: a second pick made while the first is still being made small stays behind it, after a restart and on the server", async () => {
  const user = await startDiary();
  takeUploads();
  const slow = Promise.withResolvers<void>();
  reduce.next.mockImplementation(async (photo: Blob) => {
    if ((await textOf(photo)) === "a") await slow.promise;
    return made(photo);
  });
  goOffline();
  pick("a", "b");
  await waitFor(async () => expect(await rowsInTable("photoIntake")).toHaveLength(2), PICK_WAIT);
  // the day is left and come back to: its chooser is free again, and the second pick is reduced before the first
  await goTo("/day");
  await goTo(URL_OF_DAY);
  await toReviewStep(user, "diary");
  await screen.findByRole("button", { name: m.record_photo_add() });
  pick("c", "d");
  // the day's mood, chosen again on the way back, waits among them
  const attaching = async () =>
    (await waitingWrites()).filter((row) => row.operation === "photos.attach");
  await waitFor(async () => expect(await attaching()).toHaveLength(2), PICK_WAIT);
  expect(tiles()).toEqual(["turning", "turning", "photo", "photo"]);
  slow.resolve();
  await waitFor(async () => expect(await attaching()).toHaveLength(4), PICK_WAIT);

  await openDiary();
  goOnline();
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "c", "d"]), PICK_WAIT);
});

test("record.photo.17: on a device whose clock is behind, picked photos stand after the ones already on the day", async () => {
  const there = "pho_00000000-0000-7000-8000-000000000001";
  tagOfId.set(there, "there");
  await startDiary((state) => {
    state.record.uploads.push(there);
    // another device put it an hour ahead of this one's clock
    state.record.photos.push({ id: there, day: todayOf(), order: Date.now() + 60 * 60 * 1000 });
  });
  takeUploads();
  await waitFor(() => expect(tiles()).toEqual(["there"]), PICK_WAIT);
  pick("a", "b");
  await waitFor(() => expect(onServer()).toEqual(["there", "a", "b"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["there", "a", "b"]), PICK_WAIT);
});

test("record.photo.17: with no connection, a picked photo is drawn after the ones still waiting, before the device answers", async () => {
  await startDiary();
  goOffline();
  const day = todayOf();
  // dynamic on purpose, as `openApp`'s are: the module of the open launch
  const { enqueue } = await import("~/shared/outbox/index.ts");
  await act(async () => {
    // waiting since a clock an hour ahead of this one
    await enqueue(SEED_OWNER, "photos.attach", {
      id: "pho_00000000-0000-7000-8000-000000000007",
      day,
      today: day,
      order: Date.now() + 60 * 60 * 1000,
    });
  });
  await waitFor(() => expect(tiles()).toEqual(["photo"]), PICK_WAIT);
  pick("a");
  // nothing is awaited: this is what is drawn in the picking event
  expect(tiles()).toEqual(["photo", "turning"]);
  await waitFor(async () => expect(await rowsInTable("outbox")).toHaveLength(2), PICK_WAIT);
  expect(tiles()).toEqual(["photo", "photo"]);
});

test("record.photo.17: a place is drawn after every order this page has given, one it knows nothing more of too", async () => {
  await startDiary();
  // dynamic on purpose, as `openApp`'s are: the modules of the open launch
  const { erasePhotoSlot, openStoreOf } = await import("~/shared/outbox/index.ts");
  const { heldPlaces, keepPlaces } = await import("~/shared/outbox/photo-slots.ts");
  const store = openStoreOf(SEED_OWNER) as NabomDb;
  const day = todayOf();
  const first = "pho_00000000-0000-7000-8000-000000000008";
  const second = "pho_00000000-0000-7000-8000-000000000009";
  const ahead = Date.now() + 60 * 60 * 1000;
  await keepPlaces(store, SEED_OWNER, day, [first], [], [ahead], 5000);
  await erasePhotoSlot(SEED_OWNER, first, 5000);
  const kept = keepPlaces(store, SEED_OWNER, day, [second], [], [], 5000);
  const drawn = heldPlaces(store).get(second)?.order;
  await kept;
  expect(drawn).toBeGreaterThan(ahead);
  expect(heldPlaces(store).get(second)?.order).toBeGreaterThan(ahead);
});

test("record.photo.18: a photo on the day more than a day ahead does not turn later picks into the order they arrive", async () => {
  const there = "pho_00000000-0000-7000-8000-000000000002";
  tagOfId.set(there, "there");
  await startDiary((state) => {
    state.record.uploads.push(there);
    state.record.photos.push({
      id: there,
      day: todayOf(),
      order: Date.now() + 49 * 60 * 60 * 1000,
    });
  });
  const down = new Set(["a"]);
  takeUploads(down);
  await waitFor(() => expect(tiles()).toEqual(["there"]), PICK_WAIT);
  pick("a", "b");
  const failed = await uploadStrip();
  await waitFor(() => expect(onServer()).toEqual(["b", "there"]), PICK_WAIT);
  down.clear();
  press(failed, m.record_photo_retry());
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "there"]), PICK_WAIT);
});

test("record.photo.19: a photo taken off and put back with 되돌리기 is where it was", async () => {
  const user = await startDiary();
  takeUploads();
  pick("a", "b", "c");
  await waitFor(() => expect(tiles()).toEqual(["a", "b", "c"]), PICK_WAIT);
  await user.click(screen.getByRole("button", { name: m.record_photo_open({ n: 2 }) }));
  await user.click(await screen.findByRole("button", { name: m.record_photo_detach() }));
  await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
  await user.click(await screen.findByRole("button", { name: m.common_undo() }));
  await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
  await waitFor(() => expect(tiles()).toEqual(["a", "b", "c"]), PICK_WAIT);
});

test("record.photo.20: when the device cannot write the places, the photos still go up, in the picked order", async () => {
  await startDiary();
  const down = new Set(["b"]);
  takeUploads(down);
  // oxlint-disable-next-line typescript/unbound-method -- Called with the store as receiver.
  const add = IDBObjectStore.prototype.add;
  const full = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
    this: IDBObjectStore,
    ...asked
  ) {
    if (this.name === "photoSlots")
      throw new DOMException("the storage is full", "QuotaExceededError");
    return add.apply(this, asked);
  });
  try {
    pick("a", "b", "c");
    await waitFor(() => expect(onServer()).toEqual(["a", "c"]), PICK_WAIT);
    down.clear();
    press(await uploadStrip(), m.record_photo_retry());
    await waitFor(() => expect(onServer()).toEqual(["a", "b", "c"]), PICK_WAIT);
    expect(told.device).toHaveBeenCalledWith("photos.slot", expect.anything());
    expect(await rowsInTable("photoSlots")).toEqual([]);
  } finally {
    full.mockRestore();
  }
});

test("record.photo.32: with no connection, a photo added is one tile from the pick until it is drawn from the device", async () => {
  // jsdom has no address for a file in memory
  // oxlint-disable-next-line typescript/unbound-method -- Put back as it was, and not called from here.
  const address = URL.createObjectURL;
  URL.createObjectURL = () => "blob:from-device";
  onTestFinished(() => {
    URL.createObjectURL = address;
  });
  await startDiary();
  goOffline();
  // what stands in the grid before `사진 추가`: a turning place, a picture from the device, or one asked of the server
  const grid = watchPlace(
    // asked again as the screen goes down too: a place that is not there is nothing, not an error
    () =>
      screen
        .queryByRole("region", { name: m.record_section_diary() })
        ?.querySelector("ul:not([inert] *)") ?? null,
    (list) =>
      [...list.children]
        .slice(0, -1)
        .map((tile) => {
          if (tile.querySelector("[data-slot=photo-place]") !== null) return "turning";
          const src = tile.querySelector("img")?.getAttribute("src") ?? "";
          return src.includes("/v1/photos/") ? "server" : "device";
        })
        .join(" "),
  );
  pick("a");
  await waitFor(
    () => expect(diary().querySelector("img[src='blob:from-device']")).not.toBeNull(),
    PICK_WAIT,
  );
  expect(grid.looks()).toEqual(["", "turning", "device"]);
});
