// @vitest-environment jsdom
/**
 * A window that is behind another reads nothing from the device's store (`shared/outbox/watched.ts`, `visibility.ts`):
 * every window that reads has a read in flight when another window writes, and the write waits for it. The rows the
 * window has stay as they were; it reads as it comes to the front, and listens again from then on.
 */
import { afterEach, describe, expect, test } from "vite-plus/test";
import { deleteAllDatabases } from "./support/device-store.ts";
import { connectStore, type OutboxRow } from "~/shared/outbox/db.ts";
import { watchedRows } from "~/shared/outbox/watched.ts";

const OWNER = "usr_hidden";

let state: "visible" | "hidden" = "visible";
Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
const turn = (next: "visible" | "hidden"): void => {
  state = next;
  document.dispatchEvent(new Event("visibilitychange"));
};

afterEach(() => {
  state = "visible";
});

const row = (key: string): OutboxRow => ({
  key,
  owner: OWNER,
  operation: "days.line",
  input: {},
  createdAt: 0,
});

describe("app.offline.28: a window behind another tab", () => {
  test("app.offline.28: reads the store not at all while it is behind, keeps the rows it had, and reads and listens again as it comes to the front", async () => {
    await deleteAllDatabases();
    // this window's connection and another window's, on the one database
    const here = connectStore(OWNER);
    const elsewhere = connectStore(OWNER);
    let reads = 0;
    const waiting = watchedRows<OutboxRow>((owner) => {
      reads += 1;
      return here.outbox.where("owner").equals(owner).sortBy("seq");
    });
    const keys = (): Array<string> => waiting.rowsOf(OWNER).map((each) => each.key);
    try {
      await elsewhere.outbox.add(row("first"));
      const heard = Promise.withResolvers<void>();
      const stop = waiting.watch(OWNER, () => {
        if (keys().length === 1) heard.resolve();
      });
      await heard.promise;
      expect(keys()).toEqual(["first"]);

      // it goes behind another tab: the other window's writes cause no read here
      turn("hidden");
      const before = reads;
      await elsewhere.outbox.add(row("second"));
      await elsewhere.outbox.add(row("third"));
      // this window answers a read of its own after the writes: the store has told it, and it has read nothing for them
      await here.outbox.count();
      expect(reads).toBe(before);
      expect(keys()).toEqual(["first"]);

      // in front again: it reads, and draws what the others wrote meanwhile
      const caughtUp = Promise.withResolvers<void>();
      const stopCatchingUp = waiting.watch(OWNER, () => {
        if (keys().length === 3) caughtUp.resolve();
      });
      turn("visible");
      await caughtUp.promise;
      expect(keys()).toEqual(["first", "second", "third"]);

      // and listens: a write of the other window is drawn with nothing asking
      const listening = Promise.withResolvers<void>();
      const stopListening = waiting.watch(OWNER, () => {
        if (keys().length === 4) listening.resolve();
      });
      await elsewhere.outbox.add(row("fourth"));
      await listening.promise;
      expect(keys()).toEqual(["first", "second", "third", "fourth"]);
      stop();
      stopCatchingUp();
      stopListening();
    } finally {
      here.close();
      elsewhere.close();
    }
  });
});
