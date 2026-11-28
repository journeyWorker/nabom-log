import { deviceStore, openStoreOf } from "./db.ts";

/** Puts the two JPEGs of a picked photo on the device under the person who picked it, before its attach is queued. */
export const keepPhoto = async (
  owner: string,
  id: string,
  files: { readonly image: Blob; readonly thumbnail: Blob },
): Promise<void> => {
  await deviceStore(owner).photos.add({ id, owner, ...files, createdAt: Date.now() });
};

/** Takes the files back off the device (the attach could not be queued). A person who has gone has no store to take them from. */
export const dropPhoto = async (owner: string, id: string): Promise<void> => {
  await openStoreOf(owner)?.photos.delete(id);
};
