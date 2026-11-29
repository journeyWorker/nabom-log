import { D1Client } from "@effect/sql-d1/D1Client";
import { InsightReader } from "@nabom/application";
import {
  CARD_PHOTOS,
  DEFAULT_EMOTION_MAP,
  type MoodCount,
  monthBounds,
  occurrencesBetween,
} from "@nabom/domain";
import {
  and,
  asc,
  between,
  desc,
  eq,
  getTableColumns,
  type InferSelectModel,
  isNotNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import { dayOfRow, photoOfRow } from "./record-rows.ts";
import { restOfRow, routineOfRow, stickerOfRow } from "./routine-rows.ts";
import { itemOfRow, overrideOfRow, seriesOfRow } from "./schedule-rows.ts";
import { occurrenceOverrides, planItems, planSeries } from "./schema/schedule.ts";
import { dayEntries, moods, photos } from "./schema/record.ts";
import { restPeriods, routines, stickers } from "./schema/routine.ts";

const MonthRow = Schema.Struct({ month: Schema.String });
const decodeMonths = Schema.decodeUnknownEffect(Schema.Array(MonthRow));

/**
 * What `insight` counts, read from the tables of the plugins and never written. A month reads only the rows its numbers
 * need (the plans placed or done in it, the repeats that reach it, its stickers) and the emotions are counted by the store.
 */
export const InsightReaderD1 = (db: D1Database): Layer.Layer<InsightReader> =>
  Layer.effect(
    InsightReader,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      const failed = (what: string) => (error: unknown) => storeFailed(`read ${what}`, error);

      /** What a read of the batch gives back for a table: the rows of `select()`, keyed as drizzle keys them. */
      const rowsOf = <T extends SQLiteTable>(
        table: T,
        raw: ReadonlyArray<Record<string, unknown>>,
      ): Array<InferSelectModel<T>> => {
        const columns = Object.entries(getTableColumns(table));
        // every column of these tables is plain text or integer: the driver's value is the row's value
        return raw.map(
          (row) =>
            Object.fromEntries(
              columns.map(([key, column]) => [key, row[column.name]]),
            ) as InferSelectModel<T>,
        );
      };

      return InsightReader.of({
        read: Effect.fn("InsightReaderD1.read")(function* (owner, months, wants) {
          // Every statement of the page goes in one D1 batch: a round trip to the database costs the distance to it
          // (about 0.17 s from the Worker's colo to the primary), and the statements of a client run one after another,
          // so reading them one by one made the page's time the sum of them.
          const statements: Array<{ sql: string; params: ReadonlyArray<unknown> }> = [];
          const add = (query: { toSQL: () => { sql: string; params: Array<unknown> } }): number =>
            statements.push(query.toSQL()) - 1;

          const routinesAt = wants.routines
            ? {
                routines: add(drizzle.select().from(routines).where(eq(routines.owner, owner))),
                rests: add(drizzle.select().from(restPeriods).where(eq(restPeriods.owner, owner))),
              }
            : undefined;
          const orderAt = wants.moods
            ? add(
                drizzle
                  .select({ id: moods.id, position: moods.position })
                  .from(moods)
                  .where(eq(moods.owner, owner)),
              )
            : undefined;
          const monthsAt = months.map((month) => {
            const { from, to } = monthBounds(month);
            return {
              month,
              items: add(
                drizzle
                  .select()
                  .from(planItems)
                  .where(
                    and(
                      eq(planItems.owner, owner),
                      eq(planItems.moved, 0),
                      or(
                        and(
                          eq(planItems.placement, "date"),
                          // a plan over several days is one plan, in the month of its last day
                          or(
                            between(sql`coalesce(${planItems.endOn}, ${planItems.on})`, from, to),
                            and(eq(planItems.outcome, "done"), between(planItems.doneOn, from, to)),
                          ),
                        ),
                        // a to-do of the someday list ticked in the month (D69): in the numbers of to-dos only
                        and(
                          eq(planItems.placement, "someday"),
                          eq(planItems.outcome, "done"),
                          between(planItems.somedayDoneOn, from, to),
                        ),
                      ),
                    ),
                  ),
              ),
              series: add(
                drizzle
                  .select()
                  .from(planSeries)
                  // an ended repeat keeps the occurrences that were done or moved after its end, so `until` does not cut it
                  .where(and(eq(planSeries.owner, owner), lte(planSeries.start, to))),
              ),
              overrides: add(
                drizzle
                  .select()
                  .from(occurrenceOverrides)
                  .where(
                    and(
                      eq(occurrenceOverrides.owner, owner),
                      or(
                        between(occurrenceOverrides.originalDate, from, to),
                        and(
                          eq(occurrenceOverrides.outcome, "done"),
                          between(occurrenceOverrides.doneOn, from, to),
                        ),
                      ),
                    ),
                  ),
              ),
              stickers: add(
                drizzle
                  .select()
                  .from(stickers)
                  .where(and(eq(stickers.owner, owner), between(stickers.on, from, to))),
              ),
              moodCounts: wants.moods
                ? add(
                    drizzle
                      .select({
                        emotionId: dayEntries.mood,
                        days: sql<number>`count(*)`.as("days"),
                      })
                      .from(dayEntries)
                      .where(
                        and(
                          eq(dayEntries.owner, owner),
                          between(dayEntries.day, from, to),
                          isNotNull(dayEntries.mood),
                        ),
                      )
                      .groupBy(dayEntries.mood),
                  )
                : undefined,
              latestPhotos: wants.photos
                ? add(
                    drizzle
                      .select()
                      .from(photos)
                      .where(and(eq(photos.owner, owner), between(photos.day, from, to)))
                      .orderBy(desc(photos.day), desc(photos.position))
                      .limit(CARD_PHOTOS),
                  )
                : undefined,
              momentDays: wants.moments
                ? add(
                    drizzle
                      .select()
                      .from(dayEntries)
                      .where(and(eq(dayEntries.owner, owner), between(dayEntries.day, from, to))),
                  )
                : undefined,
              momentPhotos: wants.moments
                ? add(
                    drizzle
                      .select()
                      .from(photos)
                      .where(and(eq(photos.owner, owner), between(photos.day, from, to)))
                      .orderBy(asc(photos.day), asc(photos.position)),
                  )
                : undefined,
            };
          });

          const results = (yield* client
            .batch(
              statements.map((statement) => client.unsafe(statement.sql, [...statement.params])),
            )
            .pipe(Effect.mapError(failed("the facts of the months")))) as ReadonlyArray<
            ReadonlyArray<Record<string, unknown>>
          >;
          const at = (index: number | undefined): ReadonlyArray<Record<string, unknown>> =>
            index === undefined ? [] : (results[index] ?? []);

          const placed = new Map([
            ...[...DEFAULT_EMOTION_MAP.values()].map((each) => [each.id, each.order] as const),
            ...at(orderAt).map((row) => [String(row.id), Number(row.position)] as const),
          ]);
          return {
            routines: {
              routines: yield* Effect.forEach(rowsOf(routines, at(routinesAt?.routines)), (row) =>
                routineOfRow(row).pipe(Effect.mapError(failed("a routine"))),
              ),
              rests: yield* Effect.forEach(rowsOf(restPeriods, at(routinesAt?.rests)), (row) =>
                restOfRow(row).pipe(Effect.mapError(failed("days off"))),
              ),
            },
            emotionOrder: [...placed]
              .toSorted((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
              .map(([id]) => id),
            months: yield* Effect.forEach(monthsAt, (each) =>
              Effect.gen(function* () {
                const { from, to } = monthBounds(each.month);
                const items = yield* Effect.forEach(rowsOf(planItems, at(each.items)), (row) =>
                  itemOfRow(row).pipe(Effect.mapError(failed("a plan"))),
                );
                const series = yield* Effect.forEach(rowsOf(planSeries, at(each.series)), (row) =>
                  seriesOfRow(row).pipe(Effect.mapError(failed("a repeat"))),
                );
                const overrides = yield* Effect.forEach(
                  rowsOf(occurrenceOverrides, at(each.overrides)),
                  (row) => overrideOfRow(row).pipe(Effect.mapError(failed("an occurrence"))),
                );
                const monthStickers = yield* Effect.forEach(
                  rowsOf(stickers, at(each.stickers)),
                  (row) => stickerOfRow(row).pipe(Effect.mapError(failed("a sticker"))),
                );
                const occurrences = occurrencesBetween(series, overrides, from, to).map((view) => ({
                  originalDate: view.originalDate,
                  override: view.override,
                }));
                return {
                  month: each.month,
                  plan: { items, occurrences, overrides, stickers: monthStickers },
                  moodCounts: at(each.moodCounts).flatMap((row): Array<MoodCount> =>
                    typeof row.mood === "string"
                      ? [{ emotionId: row.mood, days: Number(row.days) }]
                      : [],
                  ),
                  latestPhotos: yield* Effect.forEach(
                    rowsOf(photos, at(each.latestPhotos)),
                    (row) => photoOfRow(row).pipe(Effect.mapError(failed("a photo"))),
                  ),
                  moments: {
                    days: yield* Effect.forEach(rowsOf(dayEntries, at(each.momentDays)), (row) =>
                      dayOfRow(row).pipe(Effect.mapError(failed("a day"))),
                    ),
                    photos: yield* Effect.forEach(rowsOf(photos, at(each.momentPhotos)), (row) =>
                      photoOfRow(row).pipe(Effect.mapError(failed("a photo"))),
                    ),
                  },
                };
              }),
            ),
          };
        }),
        monthsWithMoments: Effect.fn("InsightReaderD1.monthsWithMoments")(
          function* (owner, bounds) {
            const low = bounds.from === undefined ? "" : " AND day >= ?";
            const high = bounds.to === undefined ? "" : " AND day <= ?";
            const range = [
              ...(bounds.from === undefined ? [] : [`${bounds.from}-01`]),
              ...(bounds.to === undefined ? [] : [`${bounds.to}-31`]),
            ];
            const decoded = yield* client
              .unsafe(
                `SELECT DISTINCT substr(day, 1, 7) AS month FROM (
                 SELECT day FROM day_entries WHERE owner = ? AND diary IS NOT NULL AND trim(diary, ' ' || char(9) || char(10) || char(13)) <> ''${low}${high}
                 UNION SELECT day FROM photos WHERE owner = ?${low}${high}
               ) ORDER BY month DESC`,
                [owner, ...range, owner, ...range],
              )
              .pipe(
                Effect.flatMap(decodeMonths),
                Effect.mapError(failed("the months with moments")),
              );
            return decoded.map((row) => row.month);
          },
        ),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
