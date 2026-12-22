// @vitest-environment jsdom
/**
 * What a window did to a table is drawn at once (`change` of `shared/outbox/watched.ts`), while a read of the store
 * begun before it may answer after it. That answer is not taken: the store is asked again, and what it says then is
 * drawn, whether or not it is what the window said.
 */
import { expect, test, vi } from "vite-plus/test";
import { deleteAllDatabases } from "./support/device-store.ts";
import { connectStore, type OutboxRow } from "~/shared/outbox/db.ts";
import { watchedRows } from "~/shared/outbox/watched.ts";

const OWNER = "usr_order";
const WAIT = { timeout: 15_000 };

test("a read begun before a change and ended after it does not take the change back", async () => {
  // each read of the store answers when the test says
  const reads: Array<PromiseWithResolvers<string[]>> = [];
  const rows = watchedRows<string>(() => {
    const read = Promise.withResolvers<string[]>();
    reads.push(read);
    return read.promise;
  });
  const drawn: Array<ReadonlyArray<string>> = [];
  const stop = rows.watch(OWNER, () => drawn.push(rows.rowsOf(OWNER)));
  try {
    await vi.waitFor(() => expect(reads).toHaveLength(1), WAIT);
    rows.change(OWNER, () => ["failed"]);
    // the read that was on its way ends now, with what the store held before the change
    reads[0]?.resolve(["turning"]);
    await vi.waitFor(() => {
      expect(drawn).not.toContainEqual(["turning"]);
      expect(reads).toHaveLength(2);
    }, WAIT);
    reads[1]?.resolve(["failed", "added elsewhere"]);
    await vi.waitFor(() => expect(drawn).toHaveLength(2), WAIT);
    expect(drawn).toEqual([["failed"], ["failed", "added elsewhere"]]);
  } finally {
    stop();
  }
});

test("after a change the store's own answer is drawn over it, and another window's write is still heard", async () => {
  await deleteAllDatabases();
  // this window's connection and another window's, on the one database
  const here = connectStore(OWNER);
  const elsewhere = connectStore(OWNER);
  const waiting = watchedRows<OutboxRow>((owner) =>
    here.outbox.where("owner").equals(owner).sortBy("seq"),
  );
  const keys = (): Array<string> => waiting.rowsOf(OWNER).map((each) => each.key);
  const row = (key: string): OutboxRow => ({
    key,
    owner: OWNER,
    operation: "days.line",
    input: {},
    createdAt: 0,
  });
  let heard = 0;
  const stop = waiting.watch(OWNER, () => {
    heard += 1;
  });
  try {
    await vi.waitFor(() => expect(heard).toBeGreaterThan(0), WAIT);
    // a row this window says is there, and the store does not hold
    waiting.change(OWNER, (before) => [...before, row("not-there")]);
    expect(keys()).toEqual(["not-there"]);
    await vi.waitFor(() => expect(keys()).toEqual([]), WAIT);
    await elsewhere.outbox.add(row("theirs"));
    await vi.waitFor(() => expect(keys()).toEqual(["theirs"]), WAIT);
  } finally {
    stop();
    here.close();
    elsewhere.close();
  }
});
