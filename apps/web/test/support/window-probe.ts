/**
 * What a window of the app does with the device's store and the outbox, as one page of a real browser can be asked
 * (`windows-lab.ts` builds this file for the browser and opens it in several windows of one browser). It is the app's own
 * modules, not a copy of them: `openDevice`, `enqueue`, `flush`, `eraseDeviceStore` and the hooks the screens draw the
 * outbox with are what the app calls; the page gives them a person and presses what the app's screens would.
 */
import Dexie, { liveQuery } from "dexie";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { openDevice } from "~/app/open-device.ts";
import { deviceStore, eraseDeviceStore, openStoreOf, storeNameOf } from "~/shared/outbox/db.ts";
import { onAppliedElsewhere } from "~/shared/outbox/elsewhere.ts";
import { usePendingPhotos, usePendingRows, useRejectedRows } from "~/shared/outbox/hooks.ts";
import { enqueue, flush } from "~/shared/outbox/outbox.ts";
import { distinctDay } from "./distinct-day.ts";

/** The person the device is for: the mark `nabom.lastViewer` names, which the test puts in this origin's storage. */
export const OWNER = "usr_g1";

const hooks = { applied: () => undefined, rejected: () => undefined, stopped: () => undefined };

/** What a page did with the store, how long it took, and what it said (an error's name, `late` when it never answered). */
export interface Timed {
  readonly ms: number;
  readonly outcome: string;
}

const timed = async (work: () => Promise<unknown>, limit: number): Promise<Timed> => {
  const began = performance.now();
  const { promise: late, resolve } = Promise.withResolvers<string>();
  const timer = setTimeout(() => resolve("late"), limit);
  const outcome = await Promise.race([
    work().then(
      () => "ok",
      (error: unknown) => (error instanceof Error ? error.name : String(error)),
    ),
    late,
  ]);
  clearTimeout(timer);
  return { ms: Math.round(performance.now() - began), outcome };
};

/** What `watch` is waiting for. */
let watching:
  | Promise<{ readonly counts: ReadonlyArray<number>; readonly heard: ReadonlyArray<string> }>
  | undefined;

/** Connections made by hand, which no handler of the app answers for: a page that runs nothing, as a frozen one does. */
const held: Array<IDBDatabase> = [];
/** Windows of another build, each with a connection of its own. */
const others: Array<Dexie> = [];

/** The shape the app declares its store with (`connectStore`), for a window that declares it a little differently. */
const SHAPE = {
  outbox: "++seq, owner",
  rejected: "++id, owner",
  queryCache: "key",
  photos: "id, owner",
  drafts: "[owner+key]",
};

export const probe = {
  /**
   * A tab of the build before the one with a store for each person: the old database `nabom`, open, and no answer
   * to another connection that wants it changed or deleted.
   */
  hold: async (): Promise<void> => {
    const legacy = new Dexie("nabom");
    legacy
      .version(1)
      .stores({ outbox: "++seq, owner", rejected: "++id, owner", queryCache: "key" });
    legacy.version(2).stores(SHAPE);
    // Dexie lets go of its connection when another one wants it changed: this tab does not, as the old build did not
    legacy.on("versionchange", () => false);
    await legacy.open();
  },

  /** What the app does as it opens: the store of the last person, whatever the old database does. */
  open: async (): Promise<{ readonly result: string; readonly open: boolean }> => {
    const result = await openDevice();
    return { result, open: openStoreOf(OWNER) !== undefined };
  },

  /**
   * The window as a screen of the app has it: the store opened and what the status slot draws of it (the writes waiting,
   * the refused ones, the photos) on the page, read through the hooks the screens use. Answered once the store has been
   * asked.
   */
  screen: async (): Promise<string> => {
    await openDevice();
    await deviceStore(OWNER).outbox.count();
    const Band = () =>
      createElement(
        "p",
        { id: "band" },
        `waiting ${usePendingRows(OWNER).length} refused ${useRejectedRows(OWNER).length} photos ${usePendingPhotos(OWNER).length}`,
      );
    const root = document.createElement("div");
    document.body.append(root);
    createRoot(root).render(createElement(Band));
    return "drawn";
  },

  /** What the band on the page says now. */
  band: (): string => document.getElementById("band")?.textContent ?? "no screen",

  /** Answered once the band says `text`. */
  bandSays: (text: string): Promise<string> => {
    const { promise, resolve } = Promise.withResolvers<string>();
    const look = (): void => {
      if (probe.band() === text) {
        observer.disconnect();
        resolve(text);
      }
    };
    const observer = new MutationObserver(look);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    look();
    return promise;
  },

  /** Answered once this page is the one in front (`visible`) or has another tab in front of it (`hidden`). */
  becomes: (state: "visible" | "hidden"): Promise<string> => {
    const { promise, resolve } = Promise.withResolvers<string>();
    const look = (): void => {
      if (document.visibilityState !== state) return;
      document.removeEventListener("visibilitychange", look);
      resolve(state);
    };
    document.addEventListener("visibilitychange", look);
    look();
    return promise;
  },

  /** `count` writes put on the device with a limit of 5 seconds each, as a person's presses are; their keys. */
  write: async (tag: string, count: number): Promise<{ readonly keys: ReadonlyArray<string> }> => {
    const keys: Array<string> = [];
    for (let each = 0; each < count; each += 1) {
      const row = await enqueue(
        OWNER,
        "days.line",
        { id: distinctDay(`${tag} ${each}`), text: `${tag} ${each}`, today: "2026-11-27" },
        undefined,
        5000,
      );
      keys.push(row.key);
    }
    return { keys };
  },

  /** One write put on the device as a person's press is (`limit` is `enqueue`'s own: the app's is 5 seconds). */
  put: async (tag: string, limit: number): Promise<Timed & { readonly key?: string }> => {
    let key: string | undefined;
    const result = await timed(async () => {
      key = (
        await enqueue(
          OWNER,
          "days.line",
          { id: distinctDay(tag), text: tag, today: "2026-11-27" },
          undefined,
          limit,
        )
      ).key;
    }, limit + 10_000);
    return key === undefined ? result : { ...result, key };
  },

  flush: (steal: boolean): Promise<string> => flush(OWNER, hooks, { steal }),

  /** What `flush` said and how long it took; `late` when it had not ended after `limit` ms. */
  flushed: async (
    steal: boolean,
    limit: number,
  ): Promise<{ readonly reason: string; readonly ms: number }> => {
    const began = performance.now();
    const { promise: late, resolve } = Promise.withResolvers<string>();
    const timer = setTimeout(() => resolve("late"), limit);
    const reason = await Promise.race([flush(OWNER, hooks, { steal }), late]);
    clearTimeout(timer);
    return { reason, ms: Math.round(performance.now() - began) };
  },

  counts: async (): Promise<{ readonly outbox: number; readonly rejected: number }> => {
    const store = deviceStore(OWNER);
    return { outbox: await store.outbox.count(), rejected: await store.rejected.count() };
  },

  /**
   * This window listens to what the others do, as the app's screens do: a live query of the person's waiting writes
   * (`shared/outbox/watched.ts` reads the store so) and the rows another window says the server applied
   * (`elsewhere.ts`). `watched` is answered once the live query says none wait and `expected` rows were heard.
   */
  watch: (expected: number): void => {
    const counts: Array<number> = [];
    const heard: Array<string> = [];
    const { promise, resolve } = Promise.withResolvers<{
      readonly counts: ReadonlyArray<number>;
      readonly heard: ReadonlyArray<string>;
    }>();
    const check = (): void => {
      if (counts.at(-1) === 0 && heard.length >= expected) resolve({ counts, heard });
    };
    liveQuery(() => deviceStore(OWNER).outbox.count()).subscribe({
      next: (count) => {
        counts.push(count);
        check();
      },
      error: () => undefined,
    });
    onAppliedElsewhere((row) => {
      heard.push(row.key);
      check();
    });
    watching = promise;
  },

  watched: async (): Promise<{
    readonly counts: ReadonlyArray<number>;
    readonly heard: ReadonlyArray<string>;
  }> => {
    if (watching === undefined) throw new Error("this window does not watch");
    return watching;
  },

  /** The store opened as the app opens it, and read once (what the first screen does). */
  connect: async (): Promise<Timed> => {
    await openDevice();
    return timed(() => deviceStore(OWNER).outbox.count(), 20_000);
  },

  /** One read of the store, given up as not answered after `limit` ms. */
  read: (limit: number): Promise<Timed> => timed(() => deviceStore(OWNER).outbox.count(), limit),

  /** Whether this window has a store of the person and whether the browser's connection under it is open. */
  state: (): { readonly kept: boolean; readonly connected: boolean } => {
    const store = openStoreOf(OWNER);
    return { kept: store !== undefined, connected: store?.isOpen() === true };
  },

  /** The person signs out in this window: their store is taken off the device. Given up as not answered after `limit` ms. */
  logout: (limit: number): Promise<Timed> => timed(() => eraseDeviceStore(OWNER), limit),

  /** The databases this device holds, and how many rows its tables hold through a connection made by hand (none when the device has no database). */
  device: async (): Promise<{
    readonly databases: ReadonlyArray<string>;
    readonly rows: number | undefined;
  }> => {
    const databases = (await indexedDB.databases()).flatMap((each) =>
      each.name === undefined ? [] : [each.name],
    );
    const connection = held.at(0);
    if (connection === undefined || connection.objectStoreNames.length === 0)
      return { databases, rows: undefined };
    const tables = [...connection.objectStoreNames];
    const read = connection.transaction(tables, "readonly");
    const counts = await Promise.all(
      tables.map((table) => {
        const { promise, resolve } = Promise.withResolvers<number>();
        const counting = read.objectStore(table).count();
        counting.onsuccess = () => resolve(counting.result);
        return promise;
      }),
    );
    return { databases, rows: counts.reduce((sum, each) => sum + each, 0) };
  },

  /**
   * A connection to the person's database made by hand, which no handler answers for: another window's that cannot
   * answer a connection that wants the database changed. It never lets go until `release`.
   */
  rawHold: (): Promise<number> => {
    const { promise, resolve, reject } = Promise.withResolvers<number>();
    const asked = indexedDB.open(storeNameOf(OWNER));
    asked.onsuccess = () => {
      held.push(asked.result);
      resolve(asked.result.version);
    };
    asked.onerror = () => reject(asked.error);
    return promise;
  },

  /**
   * Asks for the person's database at the next version, as a window of a build that changed its shape does. `blocked`
   * says some other connection holds it and did not let go when asked, and the request is left pending, as the app's
   * would be; `upgraded` is the browser having made the change; `waiting` is neither after `limit` ms (a window that
   * is frozen is not asked at all, so nothing is said).
   */
  upgrade: (limit: number): Promise<"blocked" | "upgraded" | "waiting"> => {
    const { promise, resolve, reject } = Promise.withResolvers<
      "blocked" | "upgraded" | "waiting"
    >();
    setTimeout(() => resolve("waiting"), limit);
    const base = indexedDB.open(storeNameOf(OWNER));
    base.onsuccess = () => {
      const next = base.result.version + 1;
      base.result.close();
      const asked = indexedDB.open(storeNameOf(OWNER), next);
      asked.onblocked = () => resolve("blocked");
      asked.onupgradeneeded = () => undefined;
      asked.onsuccess = () => {
        asked.result.close();
        resolve("upgraded");
      };
      asked.onerror = () => reject(asked.error);
    };
    base.onerror = () => reject(base.error);
    return promise;
  },

  /**
   * A window of a build that declares the store a little differently under the same version number (an index more):
   * Dexie finds the installed shape short of what it declares and raises the database's version by itself.
   */
  patchSchema: (): Promise<Timed> => {
    const other = new Dexie(storeNameOf(OWNER));
    other.version(1).stores(SHAPE);
    other.version(2).stores({ photoIntake: "id", outbox: "++seq, owner, createdAt" });
    others.push(other);
    return timed(() => other.open(), 30_000);
  },

  /** A window of a build that declares the store at the next version, with a table more: a real upgrade through Dexie. */
  upgradeSchema: (): Promise<Timed> => {
    const other = new Dexie(storeNameOf(OWNER));
    other.version(1).stores(SHAPE);
    other.version(2).stores({ photoIntake: "id" });
    other.version(3).stores({ later: "++id" });
    others.push(other);
    return timed(() => other.open(), 30_000);
  },

  /** Lets go of what `rawHold`, `patchSchema` and `upgradeSchema` hold, as closing those windows would. */
  release: (): void => {
    for (const each of held.splice(0)) each.close();
    for (const each of others.splice(0)) each.close();
  },

  /** How many native transactions this window started on the store so far (`counting` below installs the count before the page). */
  started: (): number => Reflect.get(globalThis, "__started") ?? 0,
};

Object.defineProperty(window, "probe", { value: probe });
