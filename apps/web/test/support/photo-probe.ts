/**
 * What the page does to make a photo small, as a real browser can be asked: the app's own `reducePhoto` built for the
 * browser, and pictures made in the page (a canvas written as a JPEG, an Exif rotation put in by hand).
 */
import { upload } from "~/shared/api/call.ts";
import { reducePhoto, PhotoUnreadable } from "~/shared/lib/image/index.ts";

// A 64 × 48 red frame encoded by the system HEIC encoder, not a JPEG with a different file name.
const HEIC = [
  "AAAAJGZ0eXBoZWljAAAAAG1pZjFNaVBybWlhZk1pSEJoZWljAAABhm1ldGEAAAAAAAAAIWhkbHIA",
  "AAAAAAAAAHBpY3QAAAAAAAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAA",
  "AAABAAAADnBpdG0AAAAAAAEAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAOZp",
  "cHJwAAAAxWlwY28AAAATY29scm5jbHgAAgACAAaAAAAADGNsbGkAywBAAAAAFGlzcGUAAAAAAAAA",
  "QAAAADAAAAAJaXJvdAAAAAAQcGl4aQAAAAADCAgIAAAAcWh2Y0MBA3AAAACwAAAAAAAe8AD8/fj4",
  "AAALA6AAAQAXQAEMAf//A3AAAAMAsAAAAwAAAwAecCShAAEAI0IBAQNwAAADALAAAAMAAAMAHqAU",
  "IEHBjE4h7kWVTcCAgYAgogABAAlEAcBhcshAUyQAAAAZaXBtYQAAAAAAAAABAAEGgQIDBYaEAAAA",
  "Hmlsb2MAAAAARAAAAQABAAAAAQAAAboAAAA/AAAAAW1kYXQAAAAAAAAATwAAADsoAa+i+kbFf/8U",
  "+//v0nIewe2M9xE//5hRv/p/X//A1U/p/9AifrEQb//uE//7SAX/AqqtKM1+GSt+MA==",
].join("");

/** A JPEG of a canvas `width` by `height` with an Exif rotation segment put after the start of the file. */
const photoOf = async (
  width: number,
  height: number,
  orientation: number,
  cameraSize: boolean,
): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no canvas");
  if (cameraSize) {
    const pixels = context.createImageData(width, height);
    const words = new Uint32Array(pixels.data.buffer);
    let random = 1;
    for (let i = 0; i < words.length; i += 1) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      words[i] = 0xff000000 | (random >>> 8);
    }
    context.putImageData(pixels, 0, 0);
    context.fillStyle = "#ef1818";
    context.fillRect(0, 0, width / 4, height / 4);
  } else {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#d33");
    gradient.addColorStop(1, "#38d");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    for (let at = 0; at < 200; at += 1) {
      context.fillStyle = `hsl(${(at * 37) % 360} 70% 50%)`;
      context.fillRect((at * 97) % width, (at * 61) % height, width / 20, height / 20);
    }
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
    form.set("thumbnail", new Blob([new Uint8Array(8)]), "thumbnail.jpg");
    const seen: Array<number> = [];
    await upload("/v1/photos", form, (fraction) => seen.push(fraction));
    return { seen, answered: true };
  },
  reduceMade: async (width: number, height: number, orientation: number, cameraSize = false) => {
    const file = await photoOf(width, height, orientation, cameraSize);
    const began = performance.now();
    try {
      const made = await reducePhoto(file);
      const bitmap = await createImageBitmap(made.image);
      const canvas = new OffscreenCanvas(1, 1);
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("no canvas");
      context.drawImage(bitmap, bitmap.width - 32, 32, 1, 1, 0, 0, 1, 1);
      const corner = context.getImageData(0, 0, 1, 1).data;
      const result = {
        ok: true,
        ms: Math.round(performance.now() - began),
        width: bitmap.width,
        height: bitmap.height,
        thumbnail: await sizeOf(made.thumbnail),
        bytes: made.image.size,
        inputBytes: file.size,
        topRight: [corner[0], corner[1], corner[2]],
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
  reduceHeic: async (type: string) => {
    try {
      const file = new File(
        [Uint8Array.from(atob(HEIC), (byte) => byte.charCodeAt(0))],
        "camera.heic",
        {
          type,
        },
      );
      const made = await reducePhoto(file);
      return { ok: true, image: await sizeOf(made.image), thumbnail: await sizeOf(made.thumbnail) };
    } catch (error) {
      return error instanceof PhotoUnreadable
        ? { ok: false, why: error.why, failure: error.failure }
        : { ok: false, why: String(error) };
    }
  },
  reduceBrand: async (major: string, compatible: ReadonlyArray<string>) => {
    const bytes = new Uint8Array(16 + compatible.length * 4);
    new DataView(bytes.buffer).setUint32(0, bytes.length);
    const encoder = new TextEncoder();
    bytes.set(encoder.encode(`ftyp${major}`), 4);
    bytes.set(encoder.encode(compatible.join("")), 16);
    try {
      await reducePhoto(new Blob([bytes]));
      return { ok: true };
    } catch (error) {
      if (!(error instanceof PhotoUnreadable)) throw error;
      return { ok: false, stage: error.failure?.stage, why: error.why };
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
