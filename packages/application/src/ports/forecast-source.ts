import type {
  MidLand,
  MidTa,
  ShortForecast,
  UltraForecastBody,
  UltraNowBody,
  UvForecast,
  Zone,
} from "@nabom/domain";
import { Context, type Effect, Schema } from "effect";

/**
 * The weather service gave nothing: `no-data` (it has no such issue yet), `limit` (the day's calls are used), `key` (the key is
 * not set, not registered or has run out) or `unavailable` (it did not answer, or what came was not its answer). What is
 * kept stays, and the next run asks again.
 */
export class ForecastSourceFailed extends Schema.TaggedError<ForecastSourceFailed>()(
  "ForecastSourceFailed",
  {
    message: Schema.String,
    reason: Schema.Literals(["no-data", "limit", "key", "unavailable"]),
  },
) {}

export interface ForecastSourceShape {
  /** The short-term forecast of a grid, the issue `base` (`{ date: "YYYYMMDD", time: "HHMM" }`): every page of it. */
  readonly short: (
    nx: number,
    ny: number,
    base: { readonly date: string; readonly time: string },
  ) => Effect.Effect<ShortForecast, ForecastSourceFailed>;
  /** The observation of a grid (what is measured), made on the hour `base.time` (`HH00`) of `base.date`. */
  readonly ultraNow: (
    nx: number,
    ny: number,
    base: { readonly date: string; readonly time: string },
  ) => Effect.Effect<UltraNowBody, ForecastSourceFailed>;
  /** The ultra-short-term forecast of a grid, the issue at `base.time` (`HH30`) of `base.date`: the next six hours. */
  readonly ultraForecast: (
    nx: number,
    ny: number,
    base: { readonly date: string; readonly time: string },
  ) => Effect.Effect<UltraForecastBody, ForecastSourceFailed>;
  /** The ultraviolet index of an area (`areaNo`, ten digits), at `time` (`YYYYMMDDHH`): the last issue at or before it. */
  readonly uv: (areaNo: string, time: string) => Effect.Effect<UvForecast, ForecastSourceFailed>;
  readonly midLand: (regId: string, tmFc: string) => Effect.Effect<MidLand, ForecastSourceFailed>;
  readonly midTa: (regId: string, tmFc: string) => Effect.Effect<MidTa, ForecastSourceFailed>;
  /** The whole forecast zone list (예보구역), in one call. */
  readonly zones: Effect.Effect<ReadonlyArray<Zone>, ForecastSourceFailed>;
}

/** Needed by the weather work: where the forecasts are taken from. One key serves the four services. */
export class ForecastSource extends Context.Service<ForecastSource, ForecastSourceShape>()(
  "@nabom/application/ports/forecast-source/ForecastSource",
) {}
