import type { StoredPhotoFile } from "./db.ts";

export type PhotoFiles = { readonly image: Blob; readonly thumbnail: Blob };

/** IndexedDB in WebKit's non-persistent sessions can store bytes, but cannot store Blob/File objects. */
export const photoBytes = async ({ image, thumbnail }: PhotoFiles) => {
  const [full, small] = await Promise.all([image.arrayBuffer(), thumbnail.arrayBuffer()]);
  return {
    image: { data: full, type: image.type },
    thumbnail: { data: small, type: thumbnail.type },
  };
};

export const photoBlob = (file: StoredPhotoFile): Blob =>
  "data" in file ? new Blob([file.data], { type: file.type }) : file;
