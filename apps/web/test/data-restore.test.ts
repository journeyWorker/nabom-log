// @vitest-environment node
/**
 * The photos of a restore, over the real API (`support/real-api.ts`): the records of a restore name photos, the pack's
 * files go up through the web's own `uploadPack`, and what is refused is refused by the server's own rule.
 */
import { createElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { EMPTY_TALLY, uploadPack, type PhotoTally } from "~/pages/backup/model/restore-photos.ts";
import { ResultView } from "~/pages/backup/ui/result-view.tsx";
import {
  call,
  callAll,
  DATA_WRITES,
  download,
  exportFilePath,
  importsGet,
  importUploadPath,
  photoForm,
  PHOTO_UPLOAD_PATH,
  photosList,
  RECORD_WRITES,
  send,
  upload,
  uploadJson,
  type Import,
} from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { jpeg } from "./support/photos.ts";
import { serveRealApi, type Person } from "./support/real-api.ts";
import { screenOf, wordsOf } from "./support/screen.ts";

// A browser draws the pixels again and so leaves no place or device in the file; a test has no canvas. The stand-in
// gives the file back as it is, so a file that still carries a place reaches the server as it would from a browser
// that failed to strip it, and the server's own rule is what refuses it.
vi.mock("~/shared/lib/image/index.ts", () => ({
  reducePhoto: async (file: Blob) => ({ image: file, thumbnail: file }),
}));

const real = serveRealApi();
const noop = () => {};

/** The day the photos were on, and the day the server in process believes it is (`FIXED_NOW`). */
const DAY = "2026-11-20";
const SERVER_TODAY = "2026-11-25";

let names = 0;

/**
 * An account that had two photos on a day sends its export; a new account restores that file. The new account's records
 * name the two photos and its server holds no file of them: what a person has after a restore and before the pack.
 */
const restoredNaming = async (ids: ReadonlyArray<string>) => {
  names += 1;
  const before = await real.person(`restore-from-${names}`);
  const after = await real.person(`restore-to-${names}`);
  real.actAs(before);
  for (const id of ids) {
    await upload(PHOTO_UPLOAD_PATH, await photoForm(id, { image: jpeg(), thumbnail: jpeg() }));
    await send(RECORD_WRITES["photos.attach"], { id, day: DAY, today: SERVER_TODAY }, real.key());
  }
  const exportId = real.id("exp");
  await send(DATA_WRITES["exports.create"], { id: exportId }, real.key());
  await real.api().advanceAll();
  const bundle = await (await download(exportFilePath(exportId, "bundle"))).text();

  real.actAs(after);
  const importId = real.id("imp");
  const preview = (await uploadJson(importUploadPath(importId), bundle)) as Import;
  await send(
    DATA_WRITES["imports.apply"],
    {
      id: importId,
      planDigest: preview.planDigest,
      confirmOtherAccount: true,
      today: SERVER_TODAY,
    },
    real.key(),
  );
  await real.api().advanceAll();
  const done = await call(importsGet, { id: importId });
  if (done.state !== "done" || done.result === undefined)
    throw new Error(`the restore did not end: ${done.state}`);
  return { person: after, result: done.result };
};

/** The files the server holds of a person's photos, by photo. */
const heldOf = async (person: Person): Promise<ReadonlyArray<string>> =>
  (await real.api().media.list({ prefix: `u/${person.id}/p/` })).objects
    .map((object: { readonly key: string }) => object.key)
    .toSorted();

const filesOf = (person: Person, id: string): ReadonlyArray<string> => [
  `u/${person.id}/p/${id}/image.jpg`,
  `u/${person.id}/p/${id}/thumbnail.jpg`,
];

const namedByRecords = async (): Promise<ReadonlyArray<string>> =>
  (await callAll(photosList, { limit: 200 })).items.map((photo) => photo.id).toSorted();

const resultScreen = (result: NonNullable<Import["result"]>, tally: PhotoTally) =>
  wordsOf(
    screenOf(
      createElement(ResultView, {
        result,
        hasPhotos: true,
        pack: undefined,
        packError: false,
        tally,
        sending: false,
        online: true,
        onPickPack: noop,
        onRetryPhotos: noop,
        onClose: noop,
      }),
    ),
  );

describe("data.restore.10: the photos of a pack go up one at a time", () => {
  test("data.restore.10: two photos the records name go up, and the result says two were uploaded and none are left", async () => {
    const ids = [real.id("pho"), real.id("pho")];
    const { person, result } = await restoredNaming(ids);
    // the restored records name the photos; the server has no file of either
    expect(await namedByRecords()).toEqual(ids.toSorted());
    expect(await heldOf(person)).toEqual([]);

    const seen: Array<number> = [];
    const tally = await uploadPack({
      ids,
      read: () => jpeg(),
      onPhoto: (done) => seen.push(done.uploaded),
      signal: new AbortController().signal,
    });

    expect(tally).toEqual({ ...EMPTY_TALLY, total: 2, uploaded: 2 });
    expect(seen).toEqual([1, 2]);
    // the server holds both photos' files now
    expect(await heldOf(person)).toEqual(ids.flatMap((id) => filesOf(person, id)).toSorted());
    const words = resultScreen(result, tally);
    expect(words).toContain(m.backup_import_photos_uploaded({ count: 2 }));
    expect(words).not.toContain(m.backup_import_done_photos_left_title({ count: 0 }));
  });
});

describe("data.restore.11: a photo that carries a place", () => {
  test("data.restore.11: the server refuses it, it is counted with its reason, the clean one goes up and the restored records stand", async () => {
    const located = real.id("pho");
    const clean = real.id("pho");
    const { person, result } = await restoredNaming([located, clean]);
    const files: Readonly<Record<string, Blob>> = {
      [located]: jpeg({ exif: true }),
      [clean]: jpeg(),
    };

    const tally = await uploadPack({
      ids: [located, clean],
      read: (id) => files[id] ?? jpeg(),
      onPhoto: noop,
      signal: new AbortController().signal,
    });

    expect(tally).toEqual({ ...EMPTY_TALLY, total: 2, uploaded: 1, refused: 1 });
    // the server kept the clean photo's files and nothing of the located one
    expect(await heldOf(person)).toEqual(filesOf(person, clean).toSorted());
    // the restored records are whole: both photos are still named
    expect(await namedByRecords()).toEqual([located, clean].toSorted());
    const words = resultScreen(result, tally);
    expect(words).toContain(m.backup_import_done_photos_left_title({ count: 1 }));
    expect(words).toContain(m.backup_import_photo_reason_refused());
    expect(words).toContain(m.backup_import_added({ count: result.added }));
  });
});
