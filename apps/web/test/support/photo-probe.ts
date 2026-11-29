/**
 * What the page does to make a photo small, as a real browser can be asked: the app's own `reducePhoto` built for the
 * browser, and pictures made in the page (a canvas written as a JPEG, an Exif rotation put in by hand).
 */
import { upload } from "~/shared/api/call.ts";
import { reducePhoto, PhotoUnreadable } from "~/shared/lib/image/index.ts";

/** A JPEG of a canvas `width` by `height` with an Exif rotation segment put after the start of the file. */
const photoOf = async (width: number, height: number, orientation: number): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no canvas");
  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, "#d33");
  gradient.addColorStop(1, "#38d");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  for (let at = 0; at < 200; at += 1) {
    context.fillStyle = `hsl(${(at * 37) % 360} 70% 50%)`;
    context.fillRect((at * 97) % width, (at * 61) % height, width / 20, height / 20);
  }
  const written = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob === null ? reject(new Error("no jpeg")) : resolve(blob)),
      "image/jpeg",
      0.9,
    ),
  );
  canvas.width = 0;
  canvas.height = 0;
  if (orientation === 1) return written;
  const bytes = new Uint8Array(await written.arrayBuffer());
  const exif = [
    0xff,
    0xe1,
    0,
    34,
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
    0,
    1,
    0x01,
    0x12,
    0,
    3,
    0,
    0,
    0,
    1,
    0,
    orientation,
    0,
    0,
    0,
    0,
    0,
    0,
  ];
  return new Blob([bytes.subarray(0, 2), new Uint8Array(exif), bytes.subarray(2)], {
    type: "image/jpeg",
  });
};

const sizeOf = async (blob: Blob): Promise<string> => {
  const bitmap = await createImageBitmap(blob);
  const size = `${bitmap.width}x${bitmap.height}`;
  bitmap.close();
  return size;
};

export const probe = {
  /** A file of `megabytes` goes up as a photo's files do, and the fractions the browser reported are given back. */
  send: async (
    megabytes: number,
  ): Promise<{ readonly seen: ReadonlyArray<number>; readonly answered: boolean }> => {
    const form = new FormData();
    form.set("id", "pho_test");
    form.set("image", new Blob([new Uint8Array(megabytes * 1024 * 1024)]), "image.jpg");
    const seen: Array<number> = [];
    await upload("/v1/photos", form, (fraction) => seen.push(fraction));
    return { seen, answered: true };
  },
  reduceMade: async (width: number, height: number, orientation: number) => {
    const file = await photoOf(width, height, orientation);
    const began = performance.now();
    try {
      const made = await reducePhoto(file);
      const bitmap = await createImageBitmap(made.image);
      const result = {
        ok: true,
        ms: Math.round(performance.now() - began),
        width: bitmap.width,
        height: bitmap.height,
        thumbnail: await sizeOf(made.thumbnail),
        bytes: made.image.size,
      };
      bitmap.close();
      return result;
    } catch (error) {
      return {
        ok: false,
        ms: Math.round(performance.now() - began),
        why: error instanceof PhotoUnreadable ? error.why : String(error),
      };
    }
  },
  reduceGarbage: async () => {
    const began = performance.now();
    try {
      await reducePhoto(new Blob([new Uint8Array(4096)], { type: "image/heic" }));
      return { ok: true, ms: 0 };
    } catch (error) {
      return {
        ok: false,
        ms: Math.round(performance.now() - began),
        why: error instanceof PhotoUnreadable ? error.why : String(error),
      };
    }
  },
};

(globalThis as unknown as { probe: typeof probe }).probe = probe;
