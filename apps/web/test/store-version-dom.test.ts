// @vitest-environment jsdom
/**
 * The app never asks the browser for another version of a person's database while it runs: a database made as the app
 * has made it opens as it is, whichever windows open it and however many. A window that asks for a new version makes every
 * other window let go of its connection, and one that cannot answer (the browser froze it) holds every connection made
 * after that request (`shared/outbox/db.ts` `connectStore`). Dexie raises the version by itself when the shape it declares
 * is not the one installed, so a change of shape made without a version of its own would do it in each window that opens.
 */
import { describe, expect, test, vi } from "vite-plus/test";
// before dexie: the support puts the page's IndexedDB there, and dexie takes the one it finds when first imported
import { deleteAllDatabases, storeNameOf } from "./support/device-store.ts";
import Dexie from "dexie";
import { connectStore } from "~/shared/outbox/db.ts";

const OWNER = "usr_version";

/** A person's database made with raw IndexedDB, without the app declaring its tables. */
const installedAsShipped = (version: 10 | 20 | 30): Promise<void> => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const asked = indexedDB.open(storeNameOf(OWNER), version);
  asked.onupgradeneeded = () => {
    const db = asked.result;
    const outbox = db.createObjectStore("outbox", { keyPath: "seq", autoIncrement: true });
    outbox.createIndex("owner", "owner");
    const rejected = db.createObjectStore("rejected", { keyPath: "id", autoIncrement: true });
    rejected.createIndex("owner", "owner");
    db.createObjectStore("queryCache", { keyPath: "key" });
    const photos = db.createObjectStore("photos", { keyPath: "id" });
    photos.createIndex("owner", "owner");
    db.createObjectStore("drafts", { keyPath: ["owner", "key"] });
    if (version >= 20) db.createObjectStore("photoIntake", { keyPath: "id" });
    if (version === 30) db.createObjectStore("photoSlots", { keyPath: "id" });
  };
  asked.onsuccess = () => {
    asked.result.close();
    resolve();
  };
  asked.onerror = () => reject(asked.error);
  return promise;
};

const versionOnDevice = async (): Promise<number | undefined> =>
  (await indexedDB.databases()).find((each) => each.name === storeNameOf(OWNER))?.version;

describe("app.offline.30: the version of a person's database", () => {
  test("app.offline.30: a database made as shipped opens, in as many connections as there are windows, with no new version and nothing said by Dexie of its shape", async () => {
    await deleteAllDatabases();
    await installedAsShipped(30);
    const warned = vi.spyOn(console, "warn");

    const windows = [connectStore(OWNER), connectStore(OWNER), connectStore(OWNER)];
    try {
      await Promise.all(windows.map((each) => each.open()));
      for (const each of windows) expect(await each.outbox.count()).toBe(0);
      expect(await versionOnDevice()).toBe(30);
      expect(warned.mock.calls.flat().join(" ")).not.toContain("SchemaDiff");
    } finally {
      for (const each of windows) each.close();
      warned.mockRestore();
    }
  });

  test("app.offline.30: a database that does not exist yet is made at that same version by whichever window opens it first, and the others open it as it is", async () => {
    await deleteAllDatabases();
    const windows = [connectStore(OWNER), connectStore(OWNER), connectStore(OWNER)];
    try {
      await Promise.all(windows.map((each) => each.open()));
      expect(await versionOnDevice()).toBe(30);
    } finally {
      for (const each of windows) each.close();
    }
  });

  test("app.offline.30: upgrading the first schema preserves waiting writes and opens the photo intake", async () => {
    await deleteAllDatabases();
    await installedAsShipped(10);
    const first = await new Promise<IDBDatabase>((resolve, reject) => {
      const asked = indexedDB.open(storeNameOf(OWNER));
      asked.onsuccess = () => resolve(asked.result);
      asked.onerror = () => reject(asked.error);
    });
    await new Promise<void>((resolve, reject) => {
      const writing = first.transaction("outbox", "readwrite");
      writing.oncomplete = () => resolve();
      writing.onerror = () => reject(writing.error);
      writing.objectStore("outbox").add({ owner: OWNER, key: "waiting" });
    });
    first.close();
    const store = connectStore(OWNER);
    try {
      expect(await store.outbox.get(1)).toMatchObject({ owner: OWNER, key: "waiting" });
      expect(await store.photoIntake.count()).toBe(0);
      expect(await versionOnDevice()).toBe(30);
    } finally {
      store.close();
    }
  });
});

/** The database as the build before declares it: the second version, without the places of picked photos. */
const declaredBefore = (): Dexie => {
  const before = new Dexie(storeNameOf(OWNER));
  before.version(1).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
    photos: "id, owner",
    drafts: "[owner+key]",
  });
  before.version(2).stores({ photoIntake: "id" });
  return before;
};

const ORIGINAL = { id: "pho_waiting", input: { id: "pho_waiting" }, file: { type: "image/jpeg" } };

describe("record.photo.31: the database with the places of picked photos, and the build before it", () => {
  test("record.photo.31: a database of the build before opens with its originals, and takes places", async () => {
    await deleteAllDatabases();
    const before = declaredBefore();
    await before.table("photoIntake").add(ORIGINAL);
    before.close();
    const store = connectStore(OWNER);
    try {
      expect(await store.photoIntake.get(ORIGINAL.id)).toMatchObject(ORIGINAL);
      await store.photoSlots.add({ id: "pho_a", day: "2026-12-01", order: 1, original: false });
      expect(await store.photoSlots.count()).toBe(1);
      expect(await versionOnDevice()).toBe(30);
    } finally {
      store.close();
    }
  });

  test("record.photo.31: the build before opens the newer database, reads and writes it, and leaves the places", async () => {
    await deleteAllDatabases();
    const store = connectStore(OWNER);
    await store.photoIntake.add(ORIGINAL as never);
    await store.photoSlots.add({ id: "pho_a", day: "2026-12-01", order: 1, original: false });
    store.close();
    const before = declaredBefore();
    try {
      expect(await before.table("photoIntake").get(ORIGINAL.id)).toMatchObject(ORIGINAL);
      await before.table("photoIntake").delete(ORIGINAL.id);
    } finally {
      before.close();
    }
    const again = connectStore(OWNER);
    try {
      expect(await again.photoIntake.count()).toBe(0);
      expect(await again.photoSlots.count()).toBe(1);
      expect(await versionOnDevice()).toBe(30);
    } finally {
      again.close();
    }
  });

  test("record.photo.31: a window of the build before that stayed open lets go for the upgrade and goes on working", async () => {
    await deleteAllDatabases();
    const before = declaredBefore();
    await before.table("photoIntake").add(ORIGINAL);
    const store = connectStore(OWNER);
    try {
      expect(await store.photoIntake.count()).toBe(1);
      await before.table("photoIntake").delete(ORIGINAL.id);
      expect(await store.photoIntake.count()).toBe(0);
      expect(await versionOnDevice()).toBe(30);
    } finally {
      before.close();
      store.close();
    }
  });
});
