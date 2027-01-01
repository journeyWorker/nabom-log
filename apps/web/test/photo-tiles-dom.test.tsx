// @vitest-environment jsdom
/**
 * The photos waiting on the device are listed without their files, and a tile reads its own file once (arch-27): putting a
 * fourth photo on the device does not read the three before it again, and no tile makes a new address for a file it drew.
 */
import { goOffline, openApp, settle, useApp, waitFor } from "./support/dom.tsx";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render } from "@testing-library/react";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { scenario } from "./support/day-world.ts";
import { SEED_OWNER } from "./support/device-store.ts";

useApp();

afterEach(() => vi.restoreAllMocks());

const jpeg = (size: number): Blob => new Blob([new Uint8Array(size)], { type: "image/jpeg" });

const listed: Array<ReadonlyArray<object>> = [];

/** The tiles of the photos waiting: the modules are the open launch's own, so they are asked for after it. */
const tilesOf = async () => {
  const { PhotoThumb } = await import("~/entities/day-record/index.ts");
  const { usePendingPhotos } = await import("~/shared/outbox/index.ts");
  return function Tiles() {
    const waiting = usePendingPhotos(SEED_OWNER);
    listed.push(waiting);
    return (
      <ul>
        {waiting.map((photo) => (
          <li key={photo.id} data-photo={photo.id}>
            <PhotoThumb photoId={photo.id} size="fill" waiting />
          </li>
        ))}
      </ul>
    );
  };
};

scenario(
  "app.perf.03",
  "기기에 올라가길 기다리는 사진을 한 장 더 담아도 앞의 사진 파일을 다시 읽지 않고, 주소도 다시 만들지 않는다",
  async () => {
    goOffline();
    const { queryClient } = await import("~/app/query-client.ts");
    await openApp("/settings");
    const { deviceStore } = await import("~/shared/outbox/db.ts");
    const { enqueueReducedPhoto } = await import("~/shared/outbox/outbox.ts");
    const store = deviceStore(SEED_OWNER);
    const day = todayOf();
    const keep = async (ids: ReadonlyArray<string>) => {
      for (const id of ids) {
        const image = jpeg(2000);
        const original = {
          id,
          input: { id, day, today: day },
          file: { data: await image.arrayBuffer(), type: image.type },
        };
        await store.photoIntake.add(original);
        await enqueueReducedPhoto(
          store,
          SEED_OWNER,
          original,
          { image, thumbnail: jpeg(500) },
          5000,
        );
      }
    };
    const Tiles = await tilesOf();
    const made = vi.fn((_blob: Blob) => `blob:tile-${made.mock.calls.length}`);
    URL.createObjectURL = made as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const view = render(
      <QueryClientProvider client={queryClient}>
        <Tiles />
      </QueryClientProvider>,
    );
    await keep(["pht_1", "pht_2", "pht_3"]);
    await waitFor(() => expect(view.container.querySelectorAll("[data-photo]")).toHaveLength(3));
    await waitFor(() => expect(made).toHaveBeenCalledTimes(3));
    // what is listed names the photos and holds none of their files
    for (const row of listed.flat()) {
      expect(row).not.toHaveProperty("image");
      expect(row).not.toHaveProperty("thumbnail");
    }
    await keep(["pht_4"]);
    await waitFor(() => expect(view.container.querySelectorAll("[data-photo]")).toHaveLength(4));
    await settle(300);
    expect(made).toHaveBeenCalledTimes(4);
    view.unmount();
    await settle(100);
  },
);

scenario(
  "app.perf.04",
  "기기에서 이미 사라진 사진의 파일은 주소를 만들지 않고 타일은 자리를 지킨다",
  async () => {
    const { queryClient } = await import("~/app/query-client.ts");
    await openApp("/settings");
    const { PhotoThumb } = await import("~/entities/day-record/index.ts");
    const made = vi.fn(() => "blob:never");
    URL.createObjectURL = made as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const view = render(
      <QueryClientProvider client={queryClient}>
        <PhotoThumb photoId="pht_gone" size="fill" waiting />
      </QueryClientProvider>,
    );
    await settle(400);
    expect(made).not.toHaveBeenCalled();
    expect(view.container.querySelector("img")).toBeNull();
    // a place held for it, not a picture that failed to open
    expect(view.container.querySelector("[role=img]")).toBeNull();
    view.unmount();
    await settle(100);
  },
);

test.each(["cannot be read", "is closed"])(
  "a photo that has gone up is the server's when the device's store %s, and one still waiting keeps its place (#172)",
  async (store) => {
    const { queryClient } = await import("~/app/query-client.ts");
    await openApp("/settings");
    const { closeDeviceStore, deviceStore } = await import("~/shared/outbox/db.ts");
    const { PhotoThumb } = await import("~/entities/day-record/index.ts");
    if (store === "is closed") closeDeviceStore();
    else
      vi.spyOn(deviceStore(SEED_OWNER).photos, "get").mockImplementation(() => {
        throw new DOMException("the store failed", "UnknownError");
      });
    const view = render(
      <QueryClientProvider client={queryClient}>
        <div data-testid="up">
          <PhotoThumb photoId="pht_up" size="fill" waiting sent />
        </div>
        <div data-testid="waiting">
          <PhotoThumb photoId="pht_waiting" size="fill" waiting />
        </div>
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(view.getByTestId("up").querySelector("img")?.getAttribute("src")).toContain(
        "/v1/photos/pht_up/thumbnail",
      ),
    );
    expect(view.getByTestId("waiting").querySelector("img, [role=img]")).toBeNull();
    view.unmount();
    await settle(100);
  },
);

scenario(
  "app.photo.04",
  "올라간 사진의 타일은 서버의 그림이 올 때까지 보이던 그림을 그대로 보이고, 다른 사진의 타일이 되면 옛 그림을 남기지 않는다",
  async () => {
    goOffline();
    const { queryClient } = await import("~/app/query-client.ts");
    await openApp("/settings");
    const { deviceStore } = await import("~/shared/outbox/db.ts");
    const { enqueueReducedPhoto } = await import("~/shared/outbox/outbox.ts");
    const { PhotoThumb } = await import("~/entities/day-record/index.ts");
    const store = deviceStore(SEED_OWNER);
    const day = todayOf();
    const image = jpeg(2000);
    const original = {
      id: "pht_1",
      input: { id: "pht_1", day, today: day },
      file: { data: await image.arrayBuffer(), type: image.type },
    };
    await store.photoIntake.add(original);
    await enqueueReducedPhoto(store, SEED_OWNER, original, { image, thumbnail: jpeg(500) }, 5000);
    URL.createObjectURL = vi.fn(() => "blob:from-device");
    URL.revokeObjectURL = vi.fn();
    const tile = (photoId: string, waiting: boolean) => (
      <QueryClientProvider client={queryClient}>
        <PhotoThumb photoId={photoId} size="fill" waiting={waiting} />
      </QueryClientProvider>
    );
    const view = render(tile("pht_1", true));
    const picture = () => view.container.querySelector("img");
    await waitFor(() => expect(picture()?.getAttribute("src")).toBe("blob:from-device"));
    fireEvent.load(picture() as HTMLImageElement);
    await waitFor(() => expect(picture()?.classList).toContain("opacity-100"));
    const drawn = picture();

    // the server's picture takes its time
    const served = Promise.withResolvers<void>();
    vi.spyOn(HTMLImageElement.prototype, "decode").mockImplementation(function (
      this: HTMLImageElement,
    ) {
      return this.src.includes("/v1/photos/") ? served.promise : Promise.resolve();
    });

    // it has gone up: until the server's picture has come, the tile is as it was (no other address, not blanked)
    view.rerender(tile("pht_1", false));
    await settle(50);
    expect(picture()).toBe(drawn);
    expect(picture()?.getAttribute("src")).toBe("blob:from-device");
    expect(picture()?.classList).not.toContain("opacity-0");

    served.resolve();
    await waitFor(() =>
      expect(picture()?.getAttribute("src")).toContain("/v1/photos/pht_1/thumbnail"),
    );
    expect(picture()).toBe(drawn);
    expect(picture()?.classList).not.toContain("opacity-0");

    // another photo: nothing of the one before is left to be seen
    view.rerender(tile("pht_2", false));
    expect(picture()).not.toBe(drawn);
    expect(picture()?.classList).toContain("opacity-0");

    // the server's picture that cannot be opened is said so (the device here has no connection)
    view.rerender(tile("pht_1", false));
    fireEvent.error(picture() as HTMLImageElement);
    await waitFor(() =>
      expect(view.getByRole("img", { name: m.record_photo_offline() })).toBeDefined(),
    );
    view.unmount();
    await settle(100);
  },
);
