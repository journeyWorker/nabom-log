import { OutdoorReader } from "@nabom/application";
import type { OverrideState, PlanItemState, SeriesState } from "@nabom/domain";
import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { itemOfRow, overrideOfRow, seriesOfRow } from "./schedule-rows.ts";
import { occurrenceOverrides, planItems, planSeries } from "./schema/schedule.ts";

/** The SQL facade of the schedule's rows as the weather reads them: the plans marked outdoors, read only, never written. */
export const OutdoorReaderD1 = (db: D1Database): Layer.Layer<OutdoorReader> =>
  Layer.effect(
    OutdoorReader,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);
      return OutdoorReader.of({
        read: Effect.fn("OutdoorReaderD1.read")(function* (owner, from, to) {
          const itemRows = yield* drizzle
            .select()
            .from(planItems)
            .where(
              and(
                eq(planItems.owner, owner),
                eq(planItems.outdoor, 1),
                eq(planItems.outcome, "open"),
                eq(planItems.moved, 0),
                lte(planItems.on, to),
                or(gte(planItems.on, from), gte(planItems.endOn, from)),
              ),
            )
            .pipe(Effect.mapError(failed("read the outdoor plans")));
          const seriesRows = yield* drizzle
            .select()
            .from(planSeries)
            .where(
              and(
                eq(planSeries.owner, owner),
                or(isNull(planSeries.until), gte(planSeries.until, from)),
                lte(planSeries.start, to),
              ),
            )
            .pipe(Effect.mapError(failed("read the repeats")));
          const overrideRows = yield* drizzle
            .select()
            .from(occurrenceOverrides)
            .where(
              and(
                eq(occurrenceOverrides.owner, owner),
                gte(occurrenceOverrides.originalDate, from),
                lte(occurrenceOverrides.originalDate, to),
              ),
            )
            .pipe(Effect.mapError(failed("read what was recorded on repeats")));
          const items: ReadonlyArray<PlanItemState> = yield* Effect.forEach(itemRows, (row) =>
            itemOfRow(row).pipe(Effect.mapError(failed("read a plan"))),
          );
          const series: ReadonlyArray<SeriesState> = yield* Effect.forEach(seriesRows, (row) =>
            seriesOfRow(row).pipe(Effect.mapError(failed("read a repeat"))),
          );
          const overrides: ReadonlyArray<OverrideState> = yield* Effect.forEach(
            overrideRows,
            (row) => overrideOfRow(row).pipe(Effect.mapError(failed("read an occurrence"))),
          );
          return { items, series, overrides };
        }),
        regions: Effect.fn("OutdoorReaderD1.regions")(function* (from, to) {
          const items = yield* drizzle
            .selectDistinct({ region: planItems.placeRegion })
            .from(planItems)
            .where(
              and(
                eq(planItems.outdoor, 1),
                eq(planItems.outcome, "open"),
                lte(planItems.on, to),
                or(gte(planItems.on, from), gte(planItems.endOn, from)),
              ),
            )
            .pipe(Effect.mapError(failed("read the places of outdoor plans")));
          const repeats = yield* drizzle
            .selectDistinct({ region: planSeries.placeRegion })
            .from(planSeries)
            .where(
              and(
                eq(planSeries.outdoor, 1),
                or(isNull(planSeries.until), gte(planSeries.until, from)),
                lte(planSeries.start, to),
              ),
            )
            .pipe(Effect.mapError(failed("read the places of outdoor repeats")));
          const days = yield* drizzle
            .selectDistinct({ region: occurrenceOverrides.placeRegion })
            .from(occurrenceOverrides)
            .where(
              and(
                eq(occurrenceOverrides.outdoor, 1),
                gte(occurrenceOverrides.originalDate, from),
                lte(occurrenceOverrides.originalDate, to),
              ),
            )
            .pipe(Effect.mapError(failed("read the places of outdoor days")));
          const regions = new Set<string>();
          for (const row of [...items, ...repeats, ...days])
            if (row.region !== null) regions.add(row.region);
          return regions;
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
