import type * as Router from "@tanstack/react-router";
import { createElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { getState, resetState } from "../mocks/store.ts";
import { ExportPage } from "~/pages/backup/ui/export-page.tsx";
import { photosOfBundle, makePack, type PackMade } from "~/pages/backup/model/photo-pack.ts";
import { PhotoBlock } from "~/pages/backup/ui/photo-block.tsx";
import { OfflineLine, StartButton } from "~/pages/backup/ui/start-button.tsx";
import {
  ApiError,
  call,
  DATA_WRITES,
  download,
  exportFilePath,
  exportsGet,
  NetworkError,
  photoFileUrl,
  send,
} from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";
import { openPack, PACK_ENTRY_OVERHEAD, zipOf } from "~/shared/lib/zip.ts";
import { putPhotoOn } from "./support/photos.ts";
import { screenOf, wordsOf } from "./support/screen.ts";
import { inScenario, serveMock } from "./support/server.ts";
import { VIEWER } from "./support/world.ts";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof Router>()),
  useCanGoBack: () => false,
  useRouter: () => ({ history: { back: () => {} }, navigate: async () => {} }),
}));
/* the page is a `PageShell` now (a form over the tabs) with the device's bands in its head: a static render has no sync to ask */
vi.mock("~/widgets/app-shell/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  SyncStatus: () => null,
}));

serveMock();
const today = todayOf();
const noop = () => {};

beforeEach(() => {
  resetState(today, true);
});

/** An export that is ready (the mock takes a few seconds; the test does not wait). */
const readyExport = async (): Promise<string> => {
  const id = newId("exp");
  await send(DATA_WRITES["exports.create"], { id }, uuidv7());
  const row = getState(today).data.exports.find((each) => each.id === id);
  if (row !== undefined) row.readyAt = 0;
  return id;
};

describe("data.export.09: the photos of an export are zipped on the device", () => {
  test("data.export.09: three photos are fetched one by one and come out as one file of three, by the bundle's names", async () => {
    const day = today;
    for (let at = 0; at < 3; at += 1) await putPhotoOn(day);
    const id = await readyExport();
    const bundle = await download(exportFilePath(id, "bundle"));
    const photos = photosOfBundle(await bundle.text());
    expect(photos).toHaveLength(3);
    const made = await makePack({
      photos,
      from: 0,
      carried: undefined,
      fetchPhoto: async (photo) => download(photoFileUrl(photo.id, "image")),
      onPhoto: noop,
    });
    expect(made.next).toBe(3);
    const pack = await openPack(await zipOf(made.entries, new Date()));
    expect(pack.ids.toSorted()).toEqual(photos.map((photo) => photo.id).toSorted());
    expect(
      wordsOf(
        screenOf(
          createElement(PhotoBlock, {
            status: { kind: "done", count: 3, missing: 0 },
            waiting: 0,
            online: true,
            onClick: noop,
            onCancel: noop,
          }),
        ),
      ),
    ).toContain(m.backup_export_photos_saved({ count: 3 }));
  });
});

describe("data.export.10: more than a phone can hold", () => {
  test("data.export.10: photos go in several files, none lost, and the ones not uploaded yet are counted as left out", async () => {
    const photos = [1, 2, 3, 4].map((n) => ({
      id: `pho_01930000-0000-7000-8000-00000000000${n}`,
      date: today,
      sha256: "0".repeat(64),
      file: `photos/pho_01930000-0000-7000-8000-00000000000${n}.jpg`,
    }));
    const max = 2 * (100 + PACK_ENTRY_OVERHEAD);
    const files: Array<ReadonlyArray<string>> = [];
    let from = 0;
    let carried: PackMade["carried"];
    while (from < photos.length) {
      const made = await makePack({
        photos,
        from,
        carried,
        max,
        fetchPhoto: async () => new Blob([new Uint8Array(100)]),
        onPhoto: noop,
      });
      files.push(made.entries.map((entry) => entry.name));
      from = made.next;
      carried = made.carried;
    }
    expect(files).toHaveLength(2);
    expect(files.flat()).toEqual(photos.map((photo) => photo.file));
    const words = wordsOf(
      screenOf(
        createElement(PhotoBlock, {
          status: { kind: "partial", done: 2, total: 4, missing: 0 },
          waiting: 2,
          online: true,
          onClick: noop,
          onCancel: noop,
        }),
      ),
    );
    expect(words).toContain(m.backup_export_photos_next());
    expect(words).toContain(m.backup_export_photo_part_saved({ done: 2, total: 4 }));
    expect(words).toContain(m.backup_export_photos_waiting({ count: 2 }));
  });
});

describe("data.export.11: a bundle that cannot be received", () => {
  test("data.export.11: the server refuses a number it does not know, and the screen says the time is over and offers to export again", async () => {
    const unknown = newId("exp");
    await expect(download(exportFilePath(unknown, "bundle"))).rejects.toMatchObject({
      code: "EXPORT_NOT_FOUND",
    });
    const failed = await call(exportsGet, { id: unknown }).catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(ApiError);
    const kept = new Map([[`nabom.export.${VIEWER.id}`, unknown]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
    try {
      const words = wordsOf(
        screenOf(createElement(ExportPage), [
          { key: ["whoami"], data: VIEWER },
          { key: ["exports.get", unknown], failed: failed as Error },
        ]),
      );
      expect(words).toContain(m.backup_export_expired());
      expect(words).toContain(m.backup_export_request());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("data.export.12: no connection", () => {
  test("data.export.12: the button is off and says why, and a request that does not get through ends as a connection error", async () => {
    const id = await readyExport();
    const html = screenOf(
      createElement(StartButton, {
        label: m.backup_export_calendar(),
        onClick: noop,
        online: false,
      }),
    );
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(wordsOf(html)).toContain(m.backup_offline());
    expect(wordsOf(screenOf(createElement(OfflineLine)))).toContain(m.backup_offline());
    await inScenario("offline", async () => {
      await expect(download(exportFilePath(id, "calendar"))).rejects.toBeInstanceOf(NetworkError);
    });
    expect((await download(exportFilePath(id, "calendar"))).size).toBeGreaterThan(0);
  });
});
