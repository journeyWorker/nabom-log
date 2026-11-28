/** Photos for a test: a JPEG as far as the server looks (`checkJpeg` stops at the scan), and the web's own way of putting one on a day. */
import { PHOTO_UPLOAD_PATH, photoForm, RECORD_WRITES, send, upload } from "~/shared/api/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { newId, uuidv7 } from "~/shared/lib/ids.ts";

/** JFIF, then optionally an Exif segment (a place and a device are in it), then the scan. */
export const jpeg = (options: { exif?: boolean; size?: number } = {}): Blob => {
  const jfif = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const exif = options.exif === true ? [0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0] : [];
  const scan = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0xff, 0xd9];
  const bytes = new Uint8Array(
    Math.max(options.size ?? 0, 2 + jfif.length + exif.length + scan.length),
  );
  bytes.set([0xff, 0xd8, ...jfif, ...exif, ...scan]);
  return new Blob([bytes as BufferSource], { type: "image/jpeg" });
};

/** A photo sent by the way the screens send one (`photoForm`, `upload`), then put on `day`. Its id. */
export const putPhotoOn = async (day: string, file: Blob = jpeg()): Promise<string> => {
  const id = newId("pho");
  await upload(PHOTO_UPLOAD_PATH, await photoForm(id, { image: file, thumbnail: jpeg() }));
  await send(RECORD_WRITES["photos.attach"], { id, day, today: todayOf() }, uuidv7());
  return id;
};
