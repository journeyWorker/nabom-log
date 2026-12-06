import wasmUrl from "libheif-js/libheif-wasm/libheif.wasm?url";
import { fitWithin, IMAGE_SIDE, photoErrorName, PhotoUnreadable } from "./jpeg.ts";

const HEIF_BRANDS: Readonly<Record<string, true>> = {
  heic: true,
  heix: true,
  hevc: true,
  hevx: true,
  heim: true,
  heis: true,
  hevm: true,
  hevs: true,
  mif1: true,
  msf1: true,
};
const brandAt = (bytes: Uint8Array, offset: number): string =>
  String.fromCharCode(
    bytes[offset] ?? 0,
    bytes[offset + 1] ?? 0,
    bytes[offset + 2] ?? 0,
    bytes[offset + 3] ?? 0,
  );

/** A HEIF file identifies itself in its File Type Box; the picker may supply no useful MIME type. */
export const isHeif = (header: Uint8Array): boolean => {
  if (header.length < 16 || brandAt(header, 4) !== "ftyp") return false;
  const size = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(0);
  const end = Math.min(size, header.length);
  if (end < 16) return false;
  const major = brandAt(header, 8);
  let heif = Object.hasOwn(HEIF_BRANDS, major);
  if (major === "avif" || major === "avis") return false;
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    const brand = brandAt(header, offset);
    // AVIF also uses the generic HEIF brand; the browser already has an AV1 image decoder.
    if (brand === "avif" || brand === "avis") return false;
    heif ||= Object.hasOwn(HEIF_BRANDS, brand);
  }
  return heif;
};

const loadHeif = async () => {
  let stage: "codec_module" | "codec_wasm" = "codec_module";
  try {
    // Only HEIF selects this decoder plug-in. A static import loads the code for ordinary JPEGs too.
    const { default: load } = await import("libheif-js/libheif-wasm/libheif.js");
    stage = "codec_wasm";
    return await load({ locateFile: () => wasmUrl });
  } catch (error) {
    throw new PhotoUnreadable("HEIF decoder did not load", "other", {
      stage,
      errorName: photoErrorName(error),
    });
  }
};

export const decodeHeif = async (file: Blob): Promise<ImageBitmap> => {
  const { HeifDecoder } = await loadHeif();
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch (error) {
    throw new PhotoUnreadable("HEIF file could not be read", "other", {
      stage: "read",
      errorName: photoErrorName(error),
    });
  }
  const images = new HeifDecoder().decode(new Uint8Array(bytes));
  try {
    const primary = images.find((image) => image.is_primary());
    if (primary === undefined) throw new PhotoUnreadable("HEIF has no primary image", "format");
    const width = primary.get_width();
    const height = primary.get_height();
    const pixels = new ImageData(width, height);
    const { promise, resolve, reject } = Promise.withResolvers<ImageData>();
    // libheif applies the container's rotation, mirror and crop when decoding the primary image.
    primary.display(pixels, (data) => {
      if (data === null) reject(new PhotoUnreadable("HEIF pixels could not be decoded", "format"));
      else resolve(data);
    });
    const size = fitWithin(width, height, IMAGE_SIDE);
    return await createImageBitmap(await promise, {
      resizeWidth: size.width,
      resizeHeight: size.height,
      resizeQuality: "high",
    });
  } finally {
    for (const image of images) image.free();
  }
};
