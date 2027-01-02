import { PushStore } from "@nabom/application";
import { expect, layer } from "@effect/vitest";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { PushStoreD1 } from "../../src/index.ts";

/** A D1 that prepares a statement and loses the connection as it runs it. */
const lost = () => Promise.reject(new Error("D1_ERROR: Network connection lost."));
const db = {
  prepare: () => ({ bind: () => ({ all: lost, raw: lost, run: lost }) }),
} as unknown as D1Database;

layer(PushStoreD1(db, () => sql`1`))((it) => {
  it.effect("a read that D1 fails says why D1 failed it", () =>
    Effect.gen(function* () {
      const store = yield* PushStore;
      const failure = yield* Effect.flip(store.owners);
      expect(failure.message).toContain("list who has a device");
      expect(failure.message).toContain("D1_ERROR: Network connection lost.");
    }),
  );
});
