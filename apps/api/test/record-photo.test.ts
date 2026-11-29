import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import {
  FIXED_NOW,
  setNow,
  signInAs,
  startApi,
  type StartedApi,
} from "../../../tools/test-support/api.ts";
import {
  cleanJpeg,
  expectFoldIsProjection,
  fetchPhoto,
  jpegWith,
  PAST,
  photoId,
  photosOf,
  TOMORROW,
  upload,
} from "./record-support.ts";
import { as, journalOf, person, TODAY } from "./support.ts";

let api: StartedApi;
let boss: string;

beforeAll(async () => {
  api = await startApi();
  boss = await signInAs(api.db, { id: "usr_boss", email: "boss@example.com" });
});
afterAll(async () => {
  await api.close();
});

type Who = Awaited<ReturnType<typeof person>>;

const attach = (p: Who, id: string, day: string, today = TODAY) =>
  as(api, p.cookie).write("POST", `/v1/photos/${id}/attach`, { day, today });

const filesOf = async (owner: string): Promise<Array<string>> =>
  (await api.media.list({ prefix: `u/${owner}/` })).objects.map((object) => object.key).toSorted();

describe("photos", () => {
  test("record.photo.01: photos without a place are stored privately and go on a day in the order they were chosen", async () => {
    const p = await person(api, boss, "ph1");
    const ids = [photoId(), photoId(), photoId()];
    for (const id of ids) {
      const sent = await upload(api, p.cookie, id, {
        image: cleanJpeg(500),
        thumbnail: cleanJpeg(10),
      });
      expect(sent.status).toBe(200);
    }
    for (const id of ids) {
      const put = await attach(p, id, TODAY);
      expect(put.status).toBe(200);
      expect(put.body.meta.scopes).toEqual(["record:month:2026-11"]);
    }
    expect(await photosOf(api, p)).toEqual([
      { id: ids[0], day: TODAY, order: 1 },
      { id: ids[1], day: TODAY, order: 2 },
      { id: ids[2], day: TODAY, order: 3 },
    ]);
    const byDay = await as(api, p.cookie).query("/v1/photos", { where: { day: { $eq: PAST } } });
    expect(byDay.body.data.items).toEqual([]);
    expect(await filesOf(p.id)).toEqual(
      ids
        .flatMap((id) => [`u/${p.id}/p/${id}/image.jpg`, `u/${p.id}/p/${id}/thumbnail.jpg`])
        .toSorted(),
    );
    // what is stored is exactly what was sent, and it has no metadata segment
    const stored = await api.media.get(`u/${p.id}/p/${ids[0]}/image.jpg`);
    expect(new Uint8Array((await stored?.arrayBuffer()) ?? new ArrayBuffer(0))).toEqual(
      cleanJpeg(500),
    );
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual([
      "record/PhotoAttached",
      "record/PhotoAttached",
      "record/PhotoAttached",
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.photo.02: a file with Exif or XMP or IPTC, a file that is not a JPEG and one over 3 MB are refused and kept nowhere", async () => {
    const p = await person(api, boss, "ph2");
    for (const kind of ["exif", "xmp", "iptc"] as const) {
      const sent = await upload(api, p.cookie, photoId(), { image: jpegWith(kind) });
      expect(sent.status).toBe(422);
      expect(sent.body.error.code).toBe("PHOTO_INVALID");
    }
    // a comment segment, a segment length under 2, a second start, and a start straight into an end are not clean JPEGs
    const comment = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xfe, 0x00, 0x05, 0x61, 0x62, 0x63, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9,
    ]);
    const shortLength = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9,
    ]);
    const secondStart = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9,
    ]);
    const noScan = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    for (const image of [comment, shortLength, secondStart, noScan]) {
      const sent = await upload(api, p.cookie, photoId(), { image });
      expect(sent.status).toBe(422);
      expect(sent.body.error.code).toBe("PHOTO_INVALID");
    }
    const thumbWithExif = await upload(api, p.cookie, photoId(), {
      image: cleanJpeg(),
      thumbnail: jpegWith("exif"),
    });
    expect(thumbWithExif.status).toBe(422);
    const png = await upload(api, p.cookie, photoId(), {
      image: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
    });
    expect(png.status).toBe(422);
    const big = await upload(api, p.cookie, photoId(), { image: cleanJpeg(3 * 1024 * 1024 + 1) });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe("PHOTO_TOO_LARGE");
    const wrongSum = await upload(
      api,
      p.cookie,
      photoId(),
      { image: cleanJpeg() },
      { imageSha256: "00".repeat(32) },
    );
    expect(wrongSum.status).toBe(422);
    const noId = await upload(api, p.cookie, "not-an-id", { image: cleanJpeg() });
    expect(noId.status).toBe(400);
    expect(await filesOf(p.id)).toEqual([]);
  });

  test("record.photo.03: the owner opens a photo, a request with no login is turned away and another person's request finds nothing", async () => {
    const p = await person(api, boss, "ph3");
    const other = await person(api, boss, "ph3b");
    const id = photoId();
    const image = cleanJpeg(2000);
    expect((await upload(api, p.cookie, id, { image, thumbnail: cleanJpeg(3) })).status).toBe(200);
    const mine = await fetchPhoto(api, p.cookie, id);
    expect(mine.status).toBe(200);
    expect(mine.type).toBe("image/jpeg");
    expect(mine.cache).toContain("private");
    expect(mine.cache).toContain("immutable");
    expect(mine.bytes).toEqual(image);
    expect((await fetchPhoto(api, p.cookie, id, "thumbnail")).bytes).toEqual(cleanJpeg(3));
    for (const variant of ["image", "thumbnail"] as const) {
      const anonymous = await fetchPhoto(api, undefined, id, variant);
      expect(anonymous.status).toBe(401);
      expect(anonymous.type).toContain("application/json");
      const theirs = await fetchPhoto(api, other.cookie, id, variant);
      expect(theirs.status).toBe(404);
      expect(theirs.type).toContain("application/json");
    }
    const loggedOut = await upload(api, undefined, photoId(), { image: cleanJpeg() });
    expect(loggedOut.status).toBe(401);
    const intruder = await attach(other, id, TODAY);
    expect(intruder.status).toBe(404);
    expect(intruder.body.error.code).toBe("PHOTO_NOT_FOUND");
    expect(await filesOf(other.id)).toEqual([]);
  });

  test("record.photo.04: a day ahead, a photo not uploaded and a photo on another day are not attached", async () => {
    const p = await person(api, boss, "ph4");
    const id = photoId();
    await upload(api, p.cookie, id, { image: cleanJpeg() });
    const ahead = await attach(p, id, TOMORROW);
    expect(ahead.status).toBe(400);
    expect(ahead.body.error).toMatchObject({ code: "INPUT_INVALID", field: "/day" });
    const unknown = await attach(p, photoId(), TODAY);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe("PHOTO_NOT_FOUND");
    expect((await attach(p, id, PAST)).status).toBe(200);
    const elsewhere = await attach(p, id, TODAY);
    expect(elsewhere.status).toBe(409);
    expect(elsewhere.body.error.code).toBe("PHOTO_CONFLICT");
    const same = await attach(p, id, PAST);
    expect(same.status).toBe(200);
    expect(await photosOf(api, p)).toEqual([{ id, day: PAST, order: 1 }]);
    expect((await journalOf(api, p.id)).map((row) => row.type)).toEqual(["record/PhotoAttached"]);
  });

  test("record.photo.05: taking a photo off its day leaves the file, ends as it was when asked again, and lets it go on another day", async () => {
    const p = await person(api, boss, "ph5");
    const id = photoId();
    await upload(api, p.cookie, id, { image: cleanJpeg() });
    await attach(p, id, PAST);
    const off = await as(api, p.cookie).write("POST", `/v1/photos/${id}/detach`, { today: TODAY });
    expect(off.status).toBe(200);
    expect(off.body.data).toEqual({ id });
    expect(await photosOf(api, p)).toEqual([]);
    const again = await as(api, p.cookie).write("POST", `/v1/photos/${id}/detach`, {
      today: TODAY,
    });
    expect(again.status).toBe(200);
    expect((await fetchPhoto(api, p.cookie, id)).status).toBe(200);
    expect(await filesOf(p.id)).toHaveLength(2);
    const unknown = await as(api, p.cookie).write("POST", `/v1/photos/${photoId()}/detach`, {
      today: TODAY,
    });
    expect(unknown.status).toBe(404);
    expect((await attach(p, id, TODAY)).status).toBe(200);
    expect(await photosOf(api, p)).toEqual([{ id, day: TODAY, order: 1 }]);
    expect(await journalOf(api, p.id)).toEqual([
      { type: "record/PhotoAttached", cause: null },
      { type: "record/PhotoRemoved", cause: "correction" },
      { type: "record/PhotoAttached", cause: null },
    ]);
    await expectFoldIsProjection(api, p);
  });

  test("record.photo.06: the same photo uploaded again is the same upload, and another file under its id is refused", async () => {
    const p = await person(api, boss, "ph6");
    const id = photoId();
    expect((await upload(api, p.cookie, id, { image: cleanJpeg(10) })).status).toBe(200);
    expect((await upload(api, p.cookie, id, { image: cleanJpeg(10) })).status).toBe(200);
    const other = await upload(api, p.cookie, id, { image: cleanJpeg(20) });
    expect(other.status).toBe(409);
    expect(other.body.error.code).toBe("PHOTO_CONFLICT");
    expect((await fetchPhoto(api, p.cookie, id)).bytes).toEqual(cleanJpeg(10));
    expect(await filesOf(p.id)).toHaveLength(2);
  });

  test("record.photo.07: an upload nobody put on a day within a day is taken away, and one that was on a day stays", async () => {
    const p = await person(api, boss, "ph7");
    const old = photoId();
    const kept = photoId();
    const taken = photoId();
    const fresh = photoId();
    const day = 24 * 60 * 60 * 1000;
    setNow(FIXED_NOW - 2 * day);
    for (const id of [old, kept, taken]) await upload(api, p.cookie, id, { image: cleanJpeg() });
    // the device's day then was the 23rd: the server holds a device to a day of its own
    expect((await attach(p, kept, PAST, "2026-11-23")).status).toBe(200);
    expect((await attach(p, taken, PAST, "2026-11-23")).status).toBe(200);
    await as(api, p.cookie).write("POST", `/v1/photos/${taken}/detach`, { today: "2026-11-23" });
    setNow(FIXED_NOW - day / 2);
    await upload(api, p.cookie, fresh, { image: cleanJpeg() });
    setNow(FIXED_NOW);
    expect(await api.sweepUploads()).toBe(1);
    expect((await fetchPhoto(api, p.cookie, old)).status).toBe(404);
    for (const id of [kept, taken, fresh])
      expect((await fetchPhoto(api, p.cookie, id)).status).toBe(200);
    expect(await filesOf(p.id)).toHaveLength(6);
    expect(await api.sweepUploads()).toBe(0);
    setNow(FIXED_NOW + 2 * day);
    // the other tests of this file left uploads nobody attached: they are old by now too
    expect(await api.sweepUploads()).toBeGreaterThanOrEqual(1);
    setNow(FIXED_NOW);
    expect((await fetchPhoto(api, p.cookie, fresh)).status).toBe(404);
    expect((await fetchPhoto(api, p.cookie, taken)).status).toBe(200);
  });
});

describe("the same photo sent at once", () => {
  test("record.photo.race: of several uploads of one id with different bytes at once, one is kept and the others are refused, and the files are the kept one's", async () => {
    const p = await person(api, boss, "phrace");
    const id = photoId();
    const sizes = [300, 400, 500, 600, 700, 800];
    const sent = await Promise.all(
      sizes.map((size) =>
        upload(api, p.cookie, id, { image: cleanJpeg(size), thumbnail: cleanJpeg(10) }),
      ),
    );
    const taken = sent.filter((each) => each.status === 200);
    expect(taken).toHaveLength(1);
    expect(sent.filter((each) => each.status === 409).map((each) => each.body.error.code)).toEqual(
      Array.from({ length: sizes.length - 1 }, () => "PHOTO_CONFLICT"),
    );
    const row = await api.db
      .prepare("SELECT size FROM uploads WHERE owner = ? AND id = ?")
      .bind(p.id, id)
      .first<{ size: number }>();
    const stored = await api.media.get(`u/${p.id}/p/${id}/image.jpg`);
    expect(stored?.size).toBe(row?.size);
    // the same file sent again is taken, whenever it comes
    const again = sizes.find((size) => cleanJpeg(size).length === row?.size);
    expect(
      (await upload(api, p.cookie, id, { image: cleanJpeg(again ?? 0), thumbnail: cleanJpeg(10) }))
        .status,
    ).toBe(200);
  });
});
