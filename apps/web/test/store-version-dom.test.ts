// @vitest-environment jsdom
/**
 * The app never asks the browser for another version of a person's database while it runs: a database made as the app
 * has made it opens as it is, whichever windows open it and however many. A window that asks for a new version makes every
 * other window let go of its connection, and one that cannot answer (the browser froze it) holds every connection made
 * after that request (`shared/outbox/db.ts` `connectStore`). Dexie raises the version by itself when the shape it declares
 * is not the one installed, so a change of shape made without a version of its own would do it in each window that opens.
 */
import { describe, expect, test, vi } from "vite-plus/test";
import { deleteAllDatabases, storeNameOf } from "./support/device-store.ts";
import { connectStore } from "~/shared/outbox/db.ts";

const OWNER = "usr_version";

/** The database as the first build with a store for each person made it (Dexie's version 1 is the browser's 10), with raw IndexedDB: nothing of the app's code made it. */
const installedAsShipped = (): Promise<void> => {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const asked = indexedDB.open(storeNameOf(OWNER), 10);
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
    await installedAsShipped();
    const warned = vi.spyOn(console, "warn");

    const windows = [connectStore(OWNER), connectStore(OWNER), connectStore(OWNER)];
    try {
      await Promise.all(windows.map((each) => each.open()));
      for (const each of windows) expect(await each.outbox.count()).toBe(0);
      expect(await versionOnDevice()).toBe(10);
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
      expect(await versionOnDevice()).toBe(10);
    } finally {
      for (const each of windows) each.close();
    }
  });
});
