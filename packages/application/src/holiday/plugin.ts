import { encodeCursor, HolidaySpec, parseQuery, type Scalar } from "@nabom/contract";
import type { Plugin } from "@nabom/kernel";
import { Effect, Layer } from "effect";
import { Holiday } from "../ports/holiday.ts";
import { HolidayStore } from "../ports/holiday-store.ts";

const registry = HolidaySpec.collections.holidays.query;

/**
 * The `holiday` plugin: the red days of South Korea, read with `QUERY`. What fills the table is the Cron's daily
 * {@link refreshHolidays}; a table not filled yet is an empty list.
 */
export const holiday = (): Plugin<"holiday", Holiday, HolidayStore> => ({
  id: "holiday",
  ports: [{ spec: HolidaySpec, tag: Holiday }],
  layer: Layer.effect(
    Holiday,
    Effect.gen(function* () {
      const store = yield* HolidayStore;
      return Holiday.of({
        "holidays.list": Effect.fn("Holiday.list")(function* (_call, input) {
          const parsed = yield* Effect.fromResult(
            parseQuery(registry, { ...input, sort: input.sort ?? [{ field: "on", dir: "asc" }] }),
          );
          const rows = yield* store.list(parsed, parsed.limit + 1);
          const items = rows.slice(0, parsed.limit);
          const last = items.at(-1);
          if (rows.length <= parsed.limit || last === undefined) return { items };
          const values: ReadonlyArray<Scalar> = [...parsed.sort.map(() => last.on), last.id];
          return { items, nextCursor: encodeCursor(parsed.digest, values) };
        }),
      });
    }),
  ),
});
