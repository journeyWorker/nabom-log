import { TrialSpec, encodeCursor, parseQuery, type Scalar } from "@nabom/contract";
import type { Plugin } from "@nabom/kernel";
import { Effect, Layer } from "effect";
import { Trial } from "../ports/trial.ts";
import { TrialStore } from "../ports/trial-store.ts";

const registry = TrialSpec.collections["trial-items"].query;

/**
 * The `trial` plugin: one list, read with `QUERY`. It reads a page of `limit` items and one more to know whether
 * another page follows; the cursor of that page holds the sort values and the id of the last item of this one.
 */
export const trial = (): Plugin<"trial", Trial, TrialStore> => ({
  id: "trial",
  ports: [{ spec: TrialSpec, tag: Trial }],
  layer: Layer.effect(
    Trial,
    Effect.gen(function* () {
      const store = yield* TrialStore;
      return Trial.of({
        "trial-items.list": Effect.fn("Trial.list")(function* (_call, input) {
          const parsed = yield* Effect.fromResult(parseQuery(registry, input));
          const rows = yield* store.list(parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [
            ...parsed.sort.map((key) => (key.field === "name" ? last.name : last.on)),
            last.id,
          ];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
      });
    }),
  ),
});
