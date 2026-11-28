/**
 * The files of the photos the mock server was given. They are not in `RecordMock` (`localStorage` holds a few MB):
 * memory while the page lives, and IndexedDB so a reload keeps them. A test has no IndexedDB and keeps memory only.
 */
import Dexie, { type EntityTable } from "dexie";

export interface PhotoFile {
  readonly id: string;
  readonly image: Uint8Array;
  readonly thumbnail: Uint8Array;
  readonly imageSha256: string;
  readonly thumbnailSha256: string;
}

type FileDb = Dexie & { files: EntityTable<PhotoFile, "id"> };

const memory = new Map<string, PhotoFile>();

const open = (): FileDb | undefined => {
  if (typeof indexedDB === "undefined") return undefined;
  const db = new Dexie("nabom-mock-photos") as FileDb;
  db.version(1).stores({ files: "id" });
  return db;
};
const db = open();

export const keepPhotoFile = async (file: PhotoFile): Promise<void> => {
  memory.set(file.id, file);
  await db?.files.put(file);
};

export const findPhotoFile = async (id: string): Promise<PhotoFile | undefined> => {
  const held = memory.get(id) ?? (await db?.files.get(id));
  if (held !== undefined) memory.set(id, held);
  return held;
};
