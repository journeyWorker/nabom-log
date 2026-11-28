/**
 * What the device holds, as a test reads it: straight from IndexedDB and the browser's Cache Storage, not through the
 * app's own store (which is what is being proved). A test that says "the device keeps nothing of them" reads every
 * database the browser lists, every table of each, every file of every cache.
 */
// before dexie is read: it takes the IndexedDB the page has at the moment it is first imported
import "./dom-env.ts";
import Dexie from "dexie";
import { onTestFinished } from "vite-plus/test";
import { connectStore, storeNameOf, type NabomDb } from "~/shared/outbox/db.ts";

export { storeNameOf };

/** The names of the databases the device holds. */
export const databasesOnDevice = async (): Promise<ReadonlyArray<string>> =>
  (await indexedDB.databases()).flatMap((each) => (each.name === undefined ? [] : [each.name]));

const request = <T>(asked: IDBRequest<T>): Promise<T> => {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  asked.onsuccess = () => resolve(asked.result);
  asked.onerror = () => reject(asked.error);
  return promise;
};

/** Every table of one database and every row in it, as IndexedDB holds them. `undefined` when the device has no such database. */
export const rowsInDatabase = async (
  name: string,
): Promise<Readonly<Record<string, ReadonlyArray<unknown>>> | undefined> => {
  // opening a name the device does not hold would make it: not listed, there is nothing to read...
  if (!(await databasesOnDevice()).includes(name)) return undefined;
  const opened = indexedDB.open(name);
  // ...and a database deleted between the listing and the opening is not made here either: the upgrade that would make it is aborted
  opened.onupgradeneeded = () => opened.transaction?.abort();
  const connection = await request(opened).catch(() => undefined);
  if (connection === undefined) return undefined;
  try {
    const tables = [...connection.objectStoreNames];
    if (tables.length === 0) return {};
    const read = connection.transaction(tables, "readonly");
    const rows = await Promise.all(
      tables.map(
        async (table) => [table, await request(read.objectStore(table).getAll())] as const,
      ),
    );
    return Object.fromEntries(rows);
  } finally {
    connection.close();
  }
};

/** Every row of every table of every database the device holds, by database name. `{}` is a device with no database at all. */
export const rowsOnDevice = async (): Promise<
  Readonly<Record<string, Readonly<Record<string, ReadonlyArray<unknown>>>>>
> => {
  const held = await Promise.all(
    (await databasesOnDevice()).map(async (name) => [name, await rowsInDatabase(name)] as const),
  );
  return Object.fromEntries(
    held.flatMap(([name, rows]) => (rows === undefined ? [] : [[name, rows]])),
  );
};

/** The rows of one table of one database; none when the device has no such database or table. */
export const rowsIn = async (name: string, table: string): Promise<ReadonlyArray<unknown>> =>
  (await rowsInDatabase(name))?.[table] ?? [];

/** The rows of `table` in whichever database holds it: how a test counts what the device keeps without saying where. */
export const rowsInTable = async (table: string): Promise<ReadonlyArray<unknown>> =>
  Object.values(await rowsOnDevice()).flatMap((rows) => rows[table] ?? []);

/** Every database of the device is deleted (what a test leaves is not the next test's device). */
export const deleteAllDatabases = async (): Promise<void> => {
  for (const name of await databasesOnDevice()) {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    const deleting = indexedDB.deleteDatabase(name);
    deleting.onsuccess = () => resolve();
    deleting.onerror = () => reject(deleting.error);
    await promise;
  }
};

/** The person the mock server says is signed in. */
export const SEED_OWNER = "usr_seed001";

const connections = new Map<string, NabomDb>();

/**
 * The store of `owner` (the mock's person unless said) on its own connection, for a test to put rows in before the app
 * opens or to change one after. It is not the app's store: the app opens its own, and a sign-out that deletes the database
 * closes this one too. Asking for the store of a person the device has none for makes an empty one.
 */
export const deviceOf = (owner: string = SEED_OWNER): NabomDb => {
  const held = connections.get(owner);
  if (held !== undefined && !held.hasBeenClosed()) return held;
  const made = connectStore(owner);
  connections.set(owner, made);
  return made;
};

/** The tables of a store as the app declares them, nothing opened: for a test that changes what every table does. */
export const deviceTables = (): NabomDb => connectStore(SEED_OWNER);

const heldOpen = new Set<IDBDatabase>();

/**
 * A connection to `name` the way a tab of an old build holds it: open, with nothing listening for another connection that
 * wants to change or delete the database, so it never lets go on its own. The test lets go with `close()` (as closing the
 * tab does); what it leaves open is closed when the device is emptied. `rows` reads a table through that connection: a
 * new connection to the name waits behind any change that is waiting for this one to let go, as in a browser.
 */
export const holdOpen = async (
  name: string,
): Promise<{
  readonly close: () => void;
  readonly rows: (table: string) => Promise<ReadonlyArray<unknown>>;
}> => {
  const connection = await request(indexedDB.open(name));
  heldOpen.add(connection);
  return {
    close: () => {
      connection.close();
      heldOpen.delete(connection);
    },
    rows: (table) => request(connection.transaction(table, "readonly").objectStore(table).getAll()),
  };
};

/**
 * A database that does not answer: a tab holds it open as in `holdOpen`, and a change of its version waits for that tab
 * to let go, so every connection asked for after that waits behind the change, as in a browser (an old tab that does
 * not let go, another window of the app whose question to it was left waiting). `release()` is that tab closing: the
 * change is then undone as soon as it is allowed (it changes nothing) and the connections that waited are answered.
 */
export const holdUnanswering = async (name: string): Promise<{ readonly release: () => void }> => {
  const tab = await holdOpen(name);
  const change = indexedDB.open(name, 9999);
  change.onupgradeneeded = () => change.transaction?.abort();
  // the abort ends the change with an error: that is the end that is wanted
  change.onerror = () => undefined;
  return { release: tab.close };
};

/** The old single database `nabom` as the build before the one with a store for each person left it (the second version of its schema), with no rows. */
export const createLegacyDatabase = async (): Promise<void> => {
  const legacy = new Dexie("nabom");
  legacy.version(1).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
  });
  legacy.version(2).stores({
    outbox: "++seq, owner",
    rejected: "++id, owner",
    queryCache: "key",
    photos: "id, owner",
    drafts: "[owner+key]",
  });
  await legacy.open();
  legacy.close();
};

/** What a test leaves is not the next test's device: its connections are closed and every database is deleted. */
export const emptyDevice = async (): Promise<void> => {
  for (const connection of connections.values()) connection.close();
  connections.clear();
  for (const connection of heldOpen) connection.close();
  heldOpen.clear();
  await deleteAllDatabases();
};

/** A browser's Cache Storage to the extent the app asks of it: named caches of requests with answers. */
interface FakeCacheStorage {
  readonly keys: () => Promise<Array<string>>;
  readonly open: (name: string) => Promise<FakeCache>;
}

interface FakeCache {
  readonly keys: () => Promise<Array<Request>>;
  readonly delete: (request: Request) => Promise<boolean>;
}

/**
 * Gives the page a Cache Storage (jsdom has none) holding one cache with `paths` in it, as a service worker that keeps
 * what the page asked for would. `kept()` is what is still in it; it is taken away when the test ends.
 */
export const cacheStorageHolding = (
  paths: ReadonlyArray<string>,
): { readonly kept: () => Promise<ReadonlyArray<string>> } => {
  const entries = new Map<string, Request>(
    paths.map((path) => [path, new Request(`${location.origin}${path}`)]),
  );
  const cache: FakeCache = {
    keys: async () => [...entries.values()],
    delete: async (asked) => entries.delete(new URL(asked.url).pathname),
  };
  const storage: FakeCacheStorage = { keys: async () => ["runtime"], open: async () => cache };
  Object.defineProperty(globalThis, "caches", { value: storage, configurable: true });
  onTestFinished(() => {
    Reflect.deleteProperty(globalThis, "caches");
  });
  return { kept: async () => [...entries.keys()] };
};
