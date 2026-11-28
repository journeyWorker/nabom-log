import { checkJpeg, PHOTO_MAX_BYTES } from "@nabom/domain";
import { describe, expect, test } from "vite-plus/test";
import {
  fitWithin,
  firstWithin,
  PhotoUnreadable,
  STEPS,
  stripJpegMetadata,
} from "~/shared/lib/image.ts";

/** A JPEG segment: the marker, its length (which counts itself) and the payload. */
const segment = (marker: number, payload: ReadonlyArray<number>): ReadonlyArray<number> => [
  0xff,
  marker,
  (payload.length + 2) >> 8,
  (payload.length + 2) & 0xff,
  ...payload,
];
const text = (value: string): ReadonlyArray<number> => [...new TextEncoder().encode(value)];

const JFIF = segment(0xe0, [...text("JFIF\0"), 1, 1, 0, 0, 72, 0, 72, 0, 0]);
const ICC = segment(0xe2, text("ICC_PROFILE\0"));
const SCAN = [
  0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9,
];
const jpeg = (...segments: ReadonlyArray<ReadonlyArray<number>>) =>
  new Uint8Array([0xff, 0xd8, ...segments.flat(), ...SCAN]);

/**
 * What the canvas of WebKit writes (read from Safari 27 on macOS): JFIF, then an Exif segment and a Photoshop one with
 * the IPTC block, then the picture. The server refuses it as it is.
 */
const webkitCanvas = jpeg(
  JFIF,
  segment(0xe1, text("Exif\0\0MM\0*")),
  segment(0xed, text("Photoshop 3.0\0")),
  segment(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
  segment(0xdb, [0, 1, 2, 3]),
);

describe("a photo leaves the device without its metadata", () => {
  test("the JPEG of a WebKit canvas is refused by the server's rule, and is accepted once its segments are cut", () => {
    expect(checkJpeg(webkitCanvas)).toBe("has-metadata");
    const clean = stripJpegMetadata(webkitCanvas);
    expect(checkJpeg(clean)).toBe("ok");
    // the container is cut, the picture is the same bytes
    expect(Array.from(clean.slice(-SCAN.length))).toEqual(SCAN);
    expect(clean.length).toBeLessThan(webkitCanvas.length);
  });

  test("XMP, IPTC and comments go; JFIF and the colour profile stay", () => {
    const xmp = segment(0xe1, text("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>"));
    const bytes = jpeg(JFIF, xmp, ICC, segment(0xfe, text("taken at home")), segment(0xdb, [0, 1]));
    const clean = stripJpegMetadata(bytes);
    expect(checkJpeg(bytes)).toBe("has-metadata");
    expect(checkJpeg(clean)).toBe("ok");
    expect(new TextDecoder("latin1").decode(clean)).toContain("JFIF");
    expect(new TextDecoder("latin1").decode(clean)).toContain("ICC_PROFILE");
    expect(new TextDecoder("latin1").decode(clean)).not.toContain("xmpmeta");
    expect(new TextDecoder("latin1").decode(clean)).not.toContain("taken at home");
  });

  test("a file that is not a JPEG, or whose segments cannot be read, is not made one", () => {
    expect(() => stripJpegMetadata(new Uint8Array([1, 2, 3, 4, 5]))).toThrow(PhotoUnreadable);
    expect(() =>
      stripJpegMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0, 0])),
    ).toThrow(PhotoUnreadable);
  });
});

describe("a photo is made smaller by the same sizes the server expects", () => {
  test("the long side is 2048 and the picture is never made larger", () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
    expect(fitWithin(4032, 3024, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });

  test("the first step under the limit is taken, and none under it is a photo that cannot be sent", async () => {
    const sizes = [PHOTO_MAX_BYTES + 1, PHOTO_MAX_BYTES + 1, PHOTO_MAX_BYTES - 1];
    const tried: Array<number> = [];
    const blob = await firstWithin(PHOTO_MAX_BYTES, (step) => {
      tried.push(STEPS.indexOf(step));
      return Promise.resolve({ size: sizes[tried.length - 1] } as Blob);
    });
    expect(tried).toEqual([0, 1, 2]);
    expect(blob.size).toBe(PHOTO_MAX_BYTES - 1);
    await expect(
      firstWithin(10, () => Promise.resolve({ size: 11 } as Blob)),
    ).rejects.toBeInstanceOf(PhotoUnreadable);
  });
});
