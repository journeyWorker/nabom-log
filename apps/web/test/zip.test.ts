import { describe, expect, test } from "vite-plus/test";
import { makePack, photosOfBundle, type BundlePhoto } from "~/pages/backup/model/photo-pack.ts";
import { checkBundleFile, IMPORT_MAX_BYTES } from "~/pages/backup/model/check-file.ts";
import {
  fitsPack,
  openPack,
  PACK_ENTRY_OVERHEAD,
  PACK_MAX_BYTES,
  zipOf,
} from "~/shared/lib/zip.ts";

const photo = (n: number): BundlePhoto => ({
  id: `pho_01930000-0000-7000-8000-00000000000${n}`,
  date: "2026-11-20",
  sha256: "0".repeat(64),
  file: `photos/pho_01930000-0000-7000-8000-00000000000${n}.jpg`,
});

const file = (bytes: number): Blob => new Blob([new Uint8Array(bytes).fill(7)]);

describe("the photos of an export are zips that stop at what a phone can hold", () => {
  test("a zip takes photos until the next one would pass the limit, and always its first", () => {
    expect(fitsPack(0, PACK_MAX_BYTES * 2)).toBe(true);
    expect(fitsPack(10, 10, 10 + 10 + PACK_ENTRY_OVERHEAD)).toBe(true);
    expect(fitsPack(10, 11, 10 + 10 + PACK_ENTRY_OVERHEAD)).toBe(false);
  });

  test("a library that does not fit in one is several, each from where the last stopped, none lost", async () => {
    const photos = [1, 2, 3, 4, 5].map(photo);
    const fetched: Array<string> = [];
    const max = 3 * (100 + PACK_ENTRY_OVERHEAD);
    const packs: Array<ReadonlyArray<string>> = [];
    let from = 0;
    let carried: Awaited<ReturnType<typeof makePack>>["carried"];
    while (from < photos.length) {
      const made = await makePack({
        photos,
        from,
        carried,
        max,
        fetchPhoto: async (each) => {
          fetched.push(each.id);
          return file(100);
        },
        onPhoto: () => {},
      });
      packs.push(made.entries.map((entry) => entry.name));
      from = made.next;
      carried = made.carried;
    }
    expect(packs).toEqual(
      [photos.slice(0, 3), photos.slice(3)].map((part) => part.map((each) => each.file)),
    );
    // the photo that did not fit was fetched once, not twice
    expect(fetched).toEqual(photos.map((each) => each.id));
  });

  test("a photo the server no longer has is left out and counted; the others are still taken", async () => {
    const photos = [1, 2, 3].map(photo);
    const made = await makePack({
      photos,
      from: 0,
      carried: undefined,
      fetchPhoto: async (each) => (each.id === photos[1]?.id ? undefined : file(10)),
      onPhoto: () => {},
    });
    expect(made.entries.map((entry) => entry.name)).toEqual([photos[0]?.file, photos[2]?.file]);
    expect(made.missing).toBe(1);
  });

  test("a photo larger than the whole limit is a zip of its own", async () => {
    const photos = [1, 2].map(photo);
    const made = await makePack({
      photos,
      from: 0,
      carried: undefined,
      max: 50,
      fetchPhoto: async () => file(500),
      onPhoto: () => {},
    });
    expect(made.entries).toHaveLength(1);
    expect(made.next).toBe(1);
  });

  test("the zip is read back: the same photos by the names the bundle gives", async () => {
    const entries = [1, 2].map((n) => ({ name: photo(n).file, file: file(n * 100) }));
    const pack = await openPack(await zipOf(entries, new Date("2026-11-26T00:00:00Z")));
    expect(pack.ids).toEqual(
      entries.map((entry) => entry.name.slice("photos/".length, -".jpg".length)),
    );
    expect(pack.read(pack.ids[1] ?? "").size).toBe(200);
  });

  test("the list of photos is read from the bundle", () => {
    const text = JSON.stringify({ format: "nabom-log/export/1", events: [], photos: [photo(1)] });
    expect(photosOfBundle(text)).toEqual([photo(1)]);
  });
});

describe("a file is looked at before it is sent", () => {
  test("a bundle is let through; the others are refused with why", async () => {
    const bundle = JSON.stringify({ format: "nabom-log/export/1", events: [] });
    expect((await checkBundleFile(new Blob([bundle]))).kind).toBe("ok");
    expect(await checkBundleFile(new Blob(["x".repeat(IMPORT_MAX_BYTES + 1)]))).toEqual({
      kind: "refused",
      reason: "tooLarge",
    });
    expect(await checkBundleFile(new Blob(["nope"]))).toEqual({
      kind: "refused",
      reason: "unreadable",
    });
    expect(await checkBundleFile(new Blob(['{"entries":[]}']))).toEqual({
      kind: "refused",
      reason: "format",
    });
    expect(await checkBundleFile(new Blob(['{"format":"nabom-log/export/2"}']))).toEqual({
      kind: "refused",
      reason: "format",
    });
  });
});
