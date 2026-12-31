import { Effect } from "effect";
import { runBrowser, tryPromise } from "../runtime/index.ts";
import type { NabomDb, OutboxRow, StoredOutboxRow } from "./db.ts";
import { lineIdOf } from "./photo-line.ts";
import { turnOf } from "./photo-progress.ts";

/**
 * What is next on the line of `owner` behind the row `after`: every photo row up to the next other write, or that one
 * write. The photos that could not be taken before come last, the one tried longest ago first, so the same few never
 * keep the others from being tried; the rest are in their order, as the rows of one photo always are. Where a photo
 * stands on its day is its own `order`, whichever goes first.
 */
export const nextOnLine = (
  store: NabomDb,
  owner: string,
  after: number | undefined,
): Promise<ReadonlyArray<StoredOutboxRow>> =>
  runBrowser(
    Effect.gen(function* () {
      const line =
        after === undefined
          ? store.outbox.where("owner").equals(owner)
          : store.outbox
              .where("seq")
              .above(after)
              .and((row) => row.owner === owner);
      const rows = yield* tryPromise(() =>
        line.until((row) => lineIdOf(row) === undefined, true).toArray(),
      );
      const turn = (row: OutboxRow): number => turnOf(lineIdOf(row) ?? "");
      const photos = rows.filter((row) => lineIdOf(row) !== undefined);
      return photos.length === 0 ? rows : photos.toSorted((a, b) => turn(a) - turn(b));
    }).pipe(Effect.catchTag("BrowserOperationError", (err) => Effect.die(err.cause))),
  );
