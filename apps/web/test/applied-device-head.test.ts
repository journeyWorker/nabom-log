// @vitest-environment jsdom
/**
 * The row the device keeps of a write the server applied goes only once the reads the device keeps have that write
 * (code review 2026.12.04-2 arch-042-01). A window lets go of a write as soon as the reads it holds in memory have it,
 * but those reads reach the device's rows only a moment later (saved together, once a second), and another window may
 * hold none of the reads at all: let go of on the device at that moment, a page drawn again before the reads are saved
 * brings back reads that lack the write and nothing to draw over them, and its first frame lacks what was written.
 * The row says how far the journal had reached when the server applied the write, and the rows of the reads the write
 * touches are compared with it.
 */
import "./support/dom-env.ts";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { keepReadsOnDevice, type KeptReads } from "~/shared/auth/persist.ts";
import { closeDeviceStore, openDeviceStore } from "~/shared/outbox/db.ts";
import {
  holdApplied,
  readBroughtBack,
  releaseApplied,
  type AppliedWrite,
} from "~/shared/outbox/settling.ts";
import { whenIdle } from "~/shared/pwa/in-flight.ts";
import { touches } from "~/shared/sync/touched.ts";
import { deleteAllDatabases, rowsIn, SEED_OWNER, storeNameOf } from "./support/device-store.ts";

const VIEWER = { id: SEED_OWNER, name: "또뚱이", operator: false };
const DAY = ["plan-items.list", { on: "2026-12-04" }] as const;
const WRITE: AppliedWrite = {
  key: "k-1",
  owner: SEED_OWNER,
  operation: "plan-items.create",
  input: { id: "itm_1", title: "QA10 일정" },
  createdAt: 1,
  head: 7,
};

/** The keys of the rows the device keeps of the applied writes. */
const appliedOnDevice = async (): Promise<ReadonlyArray<string>> =>
  (await rowsIn(storeNameOf(SEED_OWNER), "queryCache")).flatMap((row) =>
    typeof row === "object" &&
    row !== null &&
    "key" in row &&
    typeof row.key === "string" &&
    row.key.startsWith("nabom-applied-writes:")
      ? [row.key]
      : [],
  );

let kept: KeptReads | undefined;
beforeEach(() => {
  localStorage.setItem("nabom.lastViewer", JSON.stringify(VIEWER));
  openDeviceStore(SEED_OWNER);
});
afterEach(async () => {
  kept?.stop();
  releaseApplied(() => true);
  closeDeviceStore();
  await deleteAllDatabases();
  localStorage.clear();
});

/** A window that keeps its reads on the device, and the read of the day saved there at journal head 5, before the write. */
const windowWithDaySaved = async (): Promise<QueryClient> => {
  const client = new QueryClient();
  kept = keepReadsOnDevice(client, () => true, touches);
  client.setQueryData(DAY, { items: [] });
  const query = client.getQueryCache().find({ queryKey: DAY });
  if (query !== undefined) readBroughtBack(query, 5);
  await kept.saveNow();
  return client;
};

describe("app.pwa.28: the device lets go of an applied write only once its saved reads have it", () => {
  test("app.pwa.28: let go of the moment the window's read has it, the write stays on the device until that read is saved there", async () => {
    const client = await windowWithDaySaved();
    holdApplied(WRITE);
    await whenIdle();
    expect(await appliedOnDevice()).toEqual(["nabom-applied-writes:k-1"]);
    /* the read of the day lands with the write (journal head 7): the window lets go of it at once */
    client.setQueryData(DAY, { items: [{ id: "itm_1" }] });
    const query = client.getQueryCache().find({ queryKey: DAY });
    if (query !== undefined) readBroughtBack(query, 7);
    releaseApplied(() => true);
    await whenIdle();
    /* the read is not saved yet: a page drawn again now would bring back the read of head 5 */
    expect(await appliedOnDevice()).toEqual(["nabom-applied-writes:k-1"]);
    await kept!.saveNow();
    await whenIdle();
    expect(await appliedOnDevice()).toEqual([]);
  });

  test("app.pwa.28: another window that holds no read of the day lets go of the write, and the device keeps it for the saved read that lacks it", async () => {
    await windowWithDaySaved();
    holdApplied(WRITE);
    await whenIdle();
    /* the other window: no read in memory, so every read it holds has the write */
    const other = keepReadsOnDevice(new QueryClient(), () => true, touches);
    releaseApplied(() => true);
    await whenIdle();
    expect(await appliedOnDevice()).toEqual(["nabom-applied-writes:k-1"]);
    other.stop();
  });

  test("app.pwa.28: a write whose reads the device does not keep, or keeps from after it, goes at once", async () => {
    const client = new QueryClient();
    kept = keepReadsOnDevice(client, () => true, touches);
    /* a read the write does not touch, saved before it */
    client.setQueryData(["routines.list"], { items: [] });
    await kept.saveNow();
    holdApplied(WRITE);
    await whenIdle();
    releaseApplied(() => true);
    await whenIdle();
    expect(await appliedOnDevice()).toEqual([]);
  });
});
