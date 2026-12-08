import { deviceStore, openStoreOf, type StoredPhotoFile } from "./db.ts";

type PhotoFiles = { readonly image: Blob; readonly thumbnail: Blob };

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

/** Puts the two JPEGs of a picked photo on the device under the person who picked it, before its attach is queued. */
export const keepPhoto = async (owner: string, id: string, files: PhotoFiles): Promise<void> => {
  const stored = await photoBytes(files);
  await deviceStore(owner).photos.add({ id, owner, ...stored, createdAt: Date.now() });
};

/** Takes the files back off the device (the attach could not be queued). A person who has gone has no store to take them from. */
export const dropPhoto = async (owner: string, id: string): Promise<void> => {
  await openStoreOf(owner)?.photos.delete(id);
};
