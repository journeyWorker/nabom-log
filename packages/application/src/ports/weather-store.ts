import type {
  MidLand,
  MidTa,
  RegionZones,
  ShortForecast,
  UltraForecast,
  UltraNow,
  UvForecast,
} from "@nabom/domain";
import type { StoreFailed } from "@nabom/kernel";
import { Context, type Effect } from "effect";

type Stored<A> = Effect.Effect<A | undefined, StoreFailed>;

export interface WeatherStoreShape {
  readonly short: (nx: number, ny: number) => Stored<ShortForecast>;
  readonly saveShort: (
    nx: number,
    ny: number,
    forecast: ShortForecast,
  ) => Effect.Effect<void, StoreFailed>;
  /** The last observation and the last ultra-short-term forecast of a grid, with the time the server took them. */
  readonly ultraNow: (nx: number, ny: number) => Stored<UltraNow>;
  readonly saveUltraNow: (
    nx: number,
    ny: number,
    now: UltraNow,
  ) => Effect.Effect<void, StoreFailed>;
  readonly ultra: (nx: number, ny: number) => Stored<UltraForecast>;
  readonly saveUltra: (
    nx: number,
    ny: number,
    forecast: UltraForecast,
  ) => Effect.Effect<void, StoreFailed>;
  readonly uv: (areaNo: string) => Stored<UvForecast>;
  readonly saveUv: (areaNo: string, forecast: UvForecast) => Effect.Effect<void, StoreFailed>;
  readonly midLand: (regId: string) => Stored<MidLand>;
  readonly saveMidLand: (forecast: MidLand) => Effect.Effect<void, StoreFailed>;
  readonly midTa: (regId: string) => Stored<MidTa>;
  readonly saveMidTa: (forecast: MidTa) => Effect.Effect<void, StoreFailed>;
  /** The zones the region table is linked to (made from the forecast zone list); `saveLinks` replaces them whole. */
  readonly links: Effect.Effect<ReadonlyArray<RegionZones>, StoreFailed>;
  readonly saveLinks: (links: ReadonlyArray<RegionZones>) => Effect.Effect<void, StoreFailed>;
  /** The 시·군·구 people chose to live in. */
  readonly homeRegions: Effect.Effect<ReadonlySet<string>, StoreFailed>;
  readonly homeRegionOf: (owner: string) => Stored<string>;
  readonly setHomeRegion: (owner: string, region: string) => Effect.Effect<void, StoreFailed>;
}

/** Needed by `weather`: the forecasts the server keeps, the zone links and the profile's place. Nothing here is in the journal. */
export class WeatherStore extends Context.Service<WeatherStore, WeatherStoreShape>()(
  "@nabom/application/ports/weather-store/WeatherStore",
) {}
