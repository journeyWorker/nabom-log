import { describe, expect, test } from "vite-plus/test";
import { seenSizeOf } from "~/shared/lib/image/size.ts";

const be = (value: number): ReadonlyArray<number> => [(value >> 8) & 0xff, value & 0xff];
const segment = (marker: number, payload: ReadonlyArray<number>): ReadonlyArray<number> => [
  0xff,
  marker,
  ...be(payload.length + 2),
  ...payload,
];
/** An Exif block (big-endian TIFF) whose first entry is the rotation. */
const exif = (orientation: number): ReadonlyArray<number> =>
  segment(0xe1, [
    0x45,
    0x78,
    0x69,
    0x66,
    0,
    0,
    0x4d,
    0x4d,
    0,
    0x2a,
    0,
    0,
    0,
    8,
    ...be(1),
    0x01,
    0x12,
    0,
    3,
    0,
    0,
    0,
    1,
    ...be(orientation),
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
/** The frame header of a JPEG: 8 bits, `height` by `width`, one component. */
const frame = (width: number, height: number, marker = 0xc0): ReadonlyArray<number> =>
  segment(marker, [8, ...be(height), ...be(width), 1, 1, 0x11, 0]);
const jpeg = (...segments: ReadonlyArray<ReadonlyArray<number>>): Uint8Array =>
  new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0]);

describe("how big a photo is, from the start of its file", () => {
  test("a JPEG's frame header says its size, a rotation of 6 or 8 turns it, and the tables before the frame are passed", () => {
    expect(seenSizeOf(jpeg(frame(12000, 9000)))).toEqual({ width: 12000, height: 9000 });
    expect(seenSizeOf(jpeg(exif(1), frame(4000, 3000)))).toEqual({ width: 4000, height: 3000 });
    expect(seenSizeOf(jpeg(exif(6), frame(4000, 3000)))).toEqual({ width: 3000, height: 4000 });
    expect(seenSizeOf(jpeg(exif(8), frame(4000, 3000)))).toEqual({ width: 3000, height: 4000 });
    expect(seenSizeOf(jpeg(exif(3), frame(4000, 3000)))).toEqual({ width: 4000, height: 3000 });
    // a table (DQT, DHT) and a progressive frame (C2) are on the way
    expect(
      seenSizeOf(
        jpeg(segment(0xdb, [0, 1, 2, 3]), segment(0xc4, [0, 1, 2]), frame(640, 480, 0xc2)),
      ),
    ).toEqual({ width: 640, height: 480 });
  });

  test("a PNG's header says its size; a file that is neither, or a JPEG with no frame in what was read, has none", () => {
    const png = new Uint8Array(33);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    png.set([0, 0, 0x0f, 0xa0, 0, 0, 0x0b, 0xb8], 16);
    expect(seenSizeOf(png)).toEqual({ width: 4000, height: 3000 });
    expect(seenSizeOf(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toBeUndefined();
    expect(seenSizeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]))).toBeUndefined();
    expect(seenSizeOf(jpeg(segment(0xe0, [1, 2, 3])))).toBeUndefined();
  });
});
