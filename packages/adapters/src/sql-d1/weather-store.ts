import { D1Client } from "@effect/sql-d1/D1Client";
import { WeatherStore } from "@nabom/application";
import {
  MidLand,
  MidTa,
  RegionZones,
  ShortForecast,
  UltraForecast,
  UltraNow,
  UvForecast,
} from "@nabom/domain";
import { and, eq } from "drizzle-orm";
import * as SQLiteD1Drizzle from "drizzle-orm/effect-d1";
import { Clock, Effect, Layer, Schema } from "effect";
import { SqlD1 } from "./client.ts";
import { storeFailed } from "./errors.ts";
import {
  forecastMid,
  forecastShort,
  forecastUltra,
  forecastUv,
  regionZones,
  weatherSettings,
} from "./schema/weather.ts";

const ShortJson = Schema.fromJsonString(ShortForecast);
const UltraNowJson = Schema.fromJsonString(UltraNow);
const UltraJson = Schema.fromJsonString(UltraForecast);
const UvJson = Schema.fromJsonString(UvForecast);
const LandJson = Schema.fromJsonString(MidLand);
const TaJson = Schema.fromJsonString(MidTa);

/** D1 binds at most 100 values to a statement: a link binds three. */
const LINKS_PER_STATEMENT = 30;

/**
 * The SQL facade of the weather: the forecasts, one row for each grid, area or zone, replaced as a new issue is taken;
 * the links of the region table to the zones; and the city, county or district each person chose. Nothing here is in the
 * journal: a forecast is the service's, and can always be taken again.
 */
export const WeatherStoreD1 = (db: D1Database): Layer.Layer<WeatherStore> =>
  Layer.effect(
    WeatherStore,
    Effect.gen(function* () {
      const drizzle = yield* SQLiteD1Drizzle.makeWithDefaults({});
      const client = yield* D1Client;
      const failed = (what: string) => (error: unknown) => storeFailed(what, error);

      const mid = Effect.fn("WeatherStoreD1.mid")(function* (regId: string, kind: "land" | "ta") {
        const rows = yield* drizzle
          .select({ body: forecastMid.body })
          .from(forecastMid)
          .where(and(eq(forecastMid.regId, regId), eq(forecastMid.kind, kind)))
          .pipe(Effect.mapError(failed("read a mid-term forecast")));
        return rows[0]?.body;
      });
      const saveMid = Effect.fn("WeatherStoreD1.saveMid")(function* (
        regId: string,
        kind: "land" | "ta",
        tmFc: string,
        body: string,
      ) {
        const takenAt = yield* Clock.currentTimeMillis;
        yield* drizzle
          .insert(forecastMid)
          .values({ regId, kind, tmFc, body, takenAt })
          .onConflictDoUpdate({
            target: [forecastMid.regId, forecastMid.kind],
            set: { tmFc, body, takenAt },
          })
          .pipe(Effect.mapError(failed("keep a mid-term forecast")));
      });

      const ultraBody = Effect.fn("WeatherStoreD1.ultraBody")(function* (
        nx: number,
        ny: number,
        kind: "now" | "fcst",
      ) {
        const rows = yield* drizzle
          .select({ body: forecastUltra.body })
          .from(forecastUltra)
          .where(
            and(eq(forecastUltra.nx, nx), eq(forecastUltra.ny, ny), eq(forecastUltra.kind, kind)),
          )
          .pipe(Effect.mapError(failed("read an ultra-short-term forecast")));
        return rows[0]?.body;
      });
      const saveUltraBody = Effect.fn("WeatherStoreD1.saveUltraBody")(function* (
        nx: number,
        ny: number,
        kind: "now" | "fcst",
        base: string,
        body: string,
        takenAt: number,
      ) {
        yield* drizzle
          .insert(forecastUltra)
          .values({ nx, ny, kind, base, body, takenAt })
          .onConflictDoUpdate({
            target: [forecastUltra.nx, forecastUltra.ny, forecastUltra.kind],
            set: { base, body, takenAt },
          })
          .pipe(Effect.mapError(failed("keep an ultra-short-term forecast")));
      });

      return WeatherStore.of({
        ultraNow: Effect.fn("WeatherStoreD1.ultraNow")(function* (nx, ny) {
          const body = yield* ultraBody(nx, ny, "now");
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(UltraNowJson)(body).pipe(
                Effect.mapError(failed("read an observation")),
              );
        }),
        saveUltraNow: Effect.fn("WeatherStoreD1.saveUltraNow")(function* (nx, ny, now) {
          const body = yield* Schema.encodeEffect(UltraNowJson)(now).pipe(
            Effect.mapError(failed("write an observation")),
          );
          yield* saveUltraBody(nx, ny, "now", now.base, body, now.takenAt);
        }),
        ultra: Effect.fn("WeatherStoreD1.ultra")(function* (nx, ny) {
          const body = yield* ultraBody(nx, ny, "fcst");
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(UltraJson)(body).pipe(
                Effect.mapError(failed("read an ultra-short-term forecast")),
              );
        }),
        saveUltra: Effect.fn("WeatherStoreD1.saveUltra")(function* (nx, ny, forecast) {
          const body = yield* Schema.encodeEffect(UltraJson)(forecast).pipe(
            Effect.mapError(failed("write an ultra-short-term forecast")),
          );
          yield* saveUltraBody(nx, ny, "fcst", forecast.base, body, forecast.takenAt);
        }),
        short: Effect.fn("WeatherStoreD1.short")(function* (nx, ny) {
          const rows = yield* drizzle
            .select({ body: forecastShort.body })
            .from(forecastShort)
            .where(and(eq(forecastShort.nx, nx), eq(forecastShort.ny, ny)))
            .pipe(Effect.mapError(failed("read a short-term forecast")));
          const body = rows[0]?.body;
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(ShortJson)(body).pipe(
                Effect.mapError(failed("read a short-term forecast")),
              );
        }),
        saveShort: Effect.fn("WeatherStoreD1.saveShort")(function* (nx, ny, forecast) {
          const body = yield* Schema.encodeEffect(ShortJson)(forecast).pipe(
            Effect.mapError(failed("write a short-term forecast")),
          );
          const takenAt = yield* Clock.currentTimeMillis;
          yield* drizzle
            .insert(forecastShort)
            .values({ nx, ny, base: forecast.base, body, takenAt })
            .onConflictDoUpdate({
              target: [forecastShort.nx, forecastShort.ny],
              set: { base: forecast.base, body, takenAt },
            })
            .pipe(Effect.mapError(failed("keep a short-term forecast")));
        }),
        uv: Effect.fn("WeatherStoreD1.uv")(function* (areaNo) {
          const rows = yield* drizzle
            .select({ body: forecastUv.body })
            .from(forecastUv)
            .where(eq(forecastUv.areaNo, areaNo))
            .pipe(Effect.mapError(failed("read an ultraviolet forecast")));
          const body = rows[0]?.body;
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(UvJson)(body).pipe(
                Effect.mapError(failed("read an ultraviolet forecast")),
              );
        }),
        saveUv: Effect.fn("WeatherStoreD1.saveUv")(function* (areaNo, forecast) {
          const body = yield* Schema.encodeEffect(UvJson)(forecast).pipe(
            Effect.mapError(failed("write an ultraviolet forecast")),
          );
          const takenAt = yield* Clock.currentTimeMillis;
          yield* drizzle
            .insert(forecastUv)
            .values({ areaNo, base: forecast.base, body, takenAt })
            .onConflictDoUpdate({
              target: forecastUv.areaNo,
              set: { base: forecast.base, body, takenAt },
            })
            .pipe(Effect.mapError(failed("keep an ultraviolet forecast")));
        }),
        midLand: Effect.fn("WeatherStoreD1.midLand")(function* (regId) {
          const body = yield* mid(regId, "land");
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(LandJson)(body).pipe(
                Effect.mapError(failed("read a mid-term forecast")),
              );
        }),
        saveMidLand: Effect.fn("WeatherStoreD1.saveMidLand")(function* (forecast) {
          const body = yield* Schema.encodeEffect(LandJson)(forecast).pipe(
            Effect.mapError(failed("write a mid-term forecast")),
          );
          yield* saveMid(forecast.regId, "land", forecast.tmFc, body);
        }),
        midTa: Effect.fn("WeatherStoreD1.midTa")(function* (regId) {
          const body = yield* mid(regId, "ta");
          return body === undefined
            ? undefined
            : yield* Schema.decodeEffect(TaJson)(body).pipe(
                Effect.mapError(failed("read mid-term temperatures")),
              );
        }),
        saveMidTa: Effect.fn("WeatherStoreD1.saveMidTa")(function* (forecast) {
          const body = yield* Schema.encodeEffect(TaJson)(forecast).pipe(
            Effect.mapError(failed("write mid-term temperatures")),
          );
          yield* saveMid(forecast.regId, "ta", forecast.tmFc, body);
        }),
        links: Effect.gen(function* () {
          const rows = yield* drizzle
            .select()
            .from(regionZones)
            .pipe(Effect.mapError(failed("read the zone links")));
          return rows.map((row): RegionZones => ({
            code: row.code,
            taRegId: row.taRegId,
            ...(row.landRegId === null ? {} : { landRegId: row.landRegId }),
          }));
        }),
        saveLinks: Effect.fn("WeatherStoreD1.saveLinks")(function* (links) {
          const inserts = Array.from(
            { length: Math.ceil(links.length / LINKS_PER_STATEMENT) },
            (_none, chunk) => {
              const built = drizzle
                .insert(regionZones)
                .values(
                  links
                    .slice(chunk * LINKS_PER_STATEMENT, (chunk + 1) * LINKS_PER_STATEMENT)
                    .map((link) => ({
                      code: link.code,
                      taRegId: link.taRegId,
                      landRegId: link.landRegId ?? null,
                    })),
                )
                .toSQL();
              return client.unsafe(built.sql, built.params);
            },
          );
          const cleared = drizzle.delete(regionZones).toSQL();
          yield* client
            .batch([client.unsafe(cleared.sql, cleared.params), ...inserts])
            .pipe(Effect.mapError(failed("replace the zone links")));
        }),
        homeRegions: Effect.gen(function* () {
          const rows = yield* drizzle
            .selectDistinct({ region: weatherSettings.homeRegion })
            .from(weatherSettings)
            .pipe(Effect.mapError(failed("read the places people live in")));
          return new Set(rows.map((row) => row.region));
        }),
        homeRegionOf: Effect.fn("WeatherStoreD1.homeRegionOf")(function* (owner) {
          const rows = yield* drizzle
            .select({ region: weatherSettings.homeRegion })
            .from(weatherSettings)
            .where(eq(weatherSettings.owner, owner))
            .pipe(Effect.mapError(failed("read the place a person lives in")));
          return rows[0]?.region;
        }),
        setHomeRegion: Effect.fn("WeatherStoreD1.setHomeRegion")(function* (owner, region) {
          yield* drizzle
            .insert(weatherSettings)
            .values({ owner, homeRegion: region })
            .onConflictDoUpdate({ target: weatherSettings.owner, set: { homeRegion: region } })
            .pipe(Effect.mapError(failed("keep the place a person lives in")));
        }),
      });
    }),
  ).pipe(Layer.provide(SqlD1(db)));
