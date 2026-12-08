// @vitest-environment jsdom
/**
 * The old single database `nabom` is cleared out on the first open (`shared/outbox/legacy-store.ts`, which says when this
 * file and that one can go). It is seeded here the way the old app left it: version 2 of its schema, the rows of two
 * people mixed in it.
 */
import { Blob as NodeBlob } from "node:buffer";
import { describe, expect, test, vi } from "vite-plus/test";
// after the DOM support: dexie reads the page's IndexedDB when it is first imported
import {
  databasesOnDevice,
  deviceOf,
  holdOpen,
  rowsIn,
  SEED_OWNER,
  storeNameOf,
} from "./support/device-store.ts";
import Dexie from "dexie";
import { m } from "~/shared/i18n/index.ts";
import { todayOf } from "~/shared/lib/dates.ts";
import { uuidv7 } from "~/shared/lib/ids.ts";
import {
  cutConnection,
  mockState,
  openApp,
  restoreConnection,
  screen,
  useApp,
  waitFor,
} from "./support/dom.tsx";
import { moveLegacyStore } from "~/shared/outbox/legacy-store.ts";
import { todayCell } from "./support/flows.tsx";

useApp();

const today = todayOf();
const FIRST = SEED_OWNER;
const SECOND = "usr_other";
const LINE = "옛 저장소에 있던 한 줄";

/** The key every try of a write sends, made once for each person's, as the app makes it when the write is put. */
const FIRST_KEY = uuidv7();
const SECOND_KEY = uuidv7();

const writeOf = (owner: string, text: string) => ({
  key: owner === FIRST ? FIRST_KEY : SECOND_KEY,
  owner,
  operation: "days.line",
  input: { id: today, text, today },
  createdAt: Date.now(),
});

/** The single database as the old app left it, with what two people had written in it. */
const seedLegacy = async (): Promise<void> => {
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
  await legacy
    .table("outbox")
    .bulkAdd([writeOf(FIRST, LINE), writeOf(SECOND, "다른 사람의 한 줄")]);
  await legacy.table("rejected").bulkAdd([
    {
      owner: FIRST,
      operation: "plan-items.complete",
      input: { id: "itm_gone", today },
      code: "PLAN_ITEM_NOT_FOUND",
      message: "x",
      createdAt: Date.now(),
    },
  ]);
  await legacy
    .table("drafts")
    .bulkAdd([{ owner: SECOND, key: `line:${today}`, text: "쓰다 만 줄", updatedAt: Date.now() }]);
  await legacy.table("photos").bulkAdd([
    {
      id: "pho_waiting",
      owner: FIRST,
      // fake-indexeddb uses Node's structured clone, which does not recognize jsdom's Blob.
      image: new NodeBlob(["image"], { type: "image/jpeg" }),
      thumbnail: new NodeBlob(["thumbnail"], { type: "image/jpeg" }),
      createdAt: Date.now(),
    },
  ]);
  await legacy.table("queryCache").bulkAdd([
    {
      key: "nabom-query-meta",
      value: JSON.stringify({ owner: FIRST, version: "0", openedAt: Date.now() }),
    },
    { key: "nabom-query-cache", value: "{}" },
  ]);
  legacy.close();
};

/** The names of the databases the device holds, in one order. */
const databases = async (): Promise<ReadonlyArray<string>> =>
  [...(await databasesOnDevice())].sort();

describe("app.logout.06: the old single database", () => {
  test("app.logout.06: each person's rows go to their own store, the old one is gone, and the first person's write goes up when they sign in", async () => {
    await seedLegacy();
    expect(await databases()).toEqual(["nabom"]);

    // no connection and nobody signed in: the app opens the login screen, and nothing is sent from what was moved
    cutConnection();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });
    expect(await databases()).toEqual([storeNameOf(SECOND), storeNameOf(FIRST)].sort());

    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toMatchObject([{ owner: FIRST }]);
    expect(await rowsIn(storeNameOf(SECOND), "outbox")).toMatchObject([{ owner: SECOND }]);
    expect(await rowsIn(storeNameOf(FIRST), "rejected")).toHaveLength(1);
    expect(await rowsIn(storeNameOf(SECOND), "rejected")).toEqual([]);
    expect(await rowsIn(storeNameOf(SECOND), "drafts")).toMatchObject([{ owner: SECOND }]);
    expect(await rowsIn(storeNameOf(FIRST), "drafts")).toEqual([]);
    expect(await rowsIn(storeNameOf(FIRST), "photos")).toMatchObject([{ id: "pho_waiting" }]);
    expect(await rowsIn(storeNameOf(SECOND), "photos")).toEqual([]);
    // the copy of the reads goes to the person it says it is of
    expect(await rowsIn(storeNameOf(FIRST), "queryCache")).toHaveLength(2);
    expect(await rowsIn(storeNameOf(SECOND), "queryCache")).toEqual([]);

    // the first person signs in: their write goes up from where it was moved to; the second's stays where it is
    restoreConnection();
    await openApp("/calendar");
    await todayCell();
    await waitFor(async () => expect(await rowsIn(storeNameOf(FIRST), "outbox")).toEqual([]), {
      timeout: 5000,
    });
    expect(mockState().record.days.find((each) => each.day === today)?.line).toBe(LINE);
    expect(await rowsIn(storeNameOf(SECOND), "outbox")).toHaveLength(1);
    expect(await databases()).not.toContain("nabom");
  });

  test("app.logout.06: a move that was cut short and begun again puts the same rows over themselves, and each is there once", async () => {
    await seedLegacy();
    // the first try had moved the first person's write before the app closed, and had not yet deleted the old database
    await deviceOf(FIRST).outbox.put({ seq: 1, ...writeOf(FIRST, LINE) });

    cutConnection();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });

    expect(await databases()).toEqual([storeNameOf(SECOND), storeNameOf(FIRST)].sort());
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toHaveLength(1);
    expect(await rowsIn(storeNameOf(SECOND), "outbox")).toHaveLength(1);
  });
});

describe("app.logout.08: a tab of the old build holds the old database", () => {
  test("app.logout.08: the screen is drawn at once, the old rows stay where they are, and they are moved on the next open", async () => {
    await seedLegacy();
    // a tab of the build before this one is still open on the device: it holds `nabom` and does not let go when asked
    const oldTab = await holdOpen("nabom");

    cutConnection();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });
    // the screen says why and what to do
    expect(screen.getByRole("status").textContent).toContain(m.sync_store_held());
    // nothing was moved and nothing was deleted: that tab may still be writing in it
    expect(await oldTab.rows("outbox")).toHaveLength(2);
    expect(await databasesOnDevice()).toEqual(["nabom"]);
    // the tab is closed: the next open moves what the database holds
    oldTab.close();
    await openApp("/calendar");
    await screen.findByRole("button", { name: m.auth_google() });
    expect(screen.queryByText(m.sync_store_held())).toBeNull();
    expect(await databases()).toEqual([storeNameOf(SECOND), storeNameOf(FIRST)].sort());
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toMatchObject([{ owner: FIRST }]);
    expect(await rowsIn(storeNameOf(SECOND), "outbox")).toMatchObject([{ owner: SECOND }]);
  }, 10_000);
});

describe("app.logout.10: a move the app has stopped waiting for", () => {
  test("app.logout.10: moves nothing and deletes nothing, however far it had come", async () => {
    await seedLegacy();
    const giveUp = new AbortController();
    const moving = moveLegacyStore(giveUp.signal);
    giveUp.abort();
    expect(await moving).toBe("held");
    expect(await databases()).toEqual(["nabom"]);

    // one that is let go as it opens a person's store (before it puts a row there) puts none of them and leaves the old database
    const late = new AbortController();
    const open = indexedDB.open.bind(indexedDB);
    const opening = vi
      .spyOn(indexedDB, "open")
      .mockImplementation((name: string, version?: number) => {
        if (name.startsWith("nabom:")) late.abort();
        return open(name, version);
      });
    try {
      expect(await moveLegacyStore(late.signal)).toBe("held");
    } finally {
      opening.mockRestore();
    }
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toEqual([]);
    expect(await rowsIn(storeNameOf(SECOND), "drafts")).toEqual([]);
    expect(await databases()).toContain("nabom");
  });

  test("app.logout.10: a move made after the app wrote in the person's store puts the old rows before the new ones and over none", async () => {
    await seedLegacy();
    // the app opened without waiting for the move and the person wrote: a line (the first row the store made, `seq` 1) and a draft
    const NEWER = uuidv7();
    await deviceOf(FIRST).outbox.add({ ...writeOf(FIRST, "새로 쓴 줄"), key: NEWER });
    await deviceOf(SECOND).drafts.put({
      owner: SECOND,
      key: `line:${today}`,
      text: "새로 쓴 초안",
      updatedAt: Date.now(),
    });

    expect(await moveLegacyStore(new AbortController().signal)).toBe("done");

    // what the old database held is first in line, what the person wrote since is still there, and the draft typed since is the person's
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toMatchObject([
      { input: { text: LINE } },
      { input: { text: "새로 쓴 줄" } },
    ]);
    expect(await rowsIn(storeNameOf(SECOND), "drafts")).toMatchObject([{ text: "새로 쓴 초안" }]);
    expect(await databases()).not.toContain("nabom");

    // the same move begun again leaves the rows as they are
    await seedLegacy();
    expect(await moveLegacyStore(new AbortController().signal)).toBe("done");
    expect(await rowsIn(storeNameOf(FIRST), "outbox")).toHaveLength(2);
    expect(await rowsIn(storeNameOf(FIRST), "rejected")).toHaveLength(1);
  });
});
