import {
  addDaysTo,
  areaNoOf,
  koreanNow,
  latestMidTmFc,
  latestShortBase,
  latestUvBase,
  linkZones,
  mergeShort,
  mergeUv,
  type Region,
  REGIONS,
  regionOf,
  type RegionZones,
} from "@nabom/domain";
import { Clock, Effect } from "effect";
import { ForecastSource } from "../ports/forecast-source.ts";
import { OutdoorReader } from "../ports/outdoor-reader.ts";
import { WeatherStore } from "../ports/weather-store.ts";

/** How far ahead an outdoor plan is looked at for the weather: ten days. */
export const NOTICE_DAYS = 10;
/** The most calls to the weather service one run makes: what is left is taken by the next run. */
export const MAX_CALLS_PER_RUN = 150;

/** What a run did: how many of each it took, and how many the service refused or did not answer. */
export interface Weathered {
  readonly zones: number;
  readonly short: number;
  readonly uv: number;
  readonly mid: number;
  readonly failed: number;
}

/**
 * Takes the zone list of the forecast service and links the region table to it (the mid-term forecast is read by zone).
 * Done once a day, and when there are no links yet. It keeps what it has when the service gives nothing.
 */
export const refreshZones = Effect.fn("Weather.refreshZones")(function* () {
  const source = yield* ForecastSource;
  const store = yield* WeatherStore;
  // failure-policy: a zone list that cannot be had is logged, and the links of the day before stay
  const zones = yield* source.zones.pipe(Effect.result);
  if (zones._tag === "Failure") {
    yield* Effect.logWarning(
      `the zone list was not taken (${zones.failure.reason}): ${zones.failure.message}`,
    );
    return false;
  }
  if (zones.success.length === 0) {
    yield* Effect.logWarning("the zone list was empty: the links are kept as they were");
    return false;
  }
  yield* store.saveLinks(linkZones(REGIONS, zones.success));
  return true;
});

interface Wanted {
  readonly regions: ReadonlyArray<Region>;
  readonly links: ReadonlyMap<string, RegionZones>;
}

const wantedOf = (codes: Iterable<string>, links: ReadonlyArray<RegionZones>): Wanted => ({
  regions: [...new Set(codes)].flatMap((code) => {
    const region = regionOf(code);
    return region === undefined ? [] : [region];
  }),
  links: new Map(links.map((link) => [link.code, link])),
});

/**
 * Takes what is stale, or with `missing` only what is not there yet (a place just chosen): for each wanted place the
 * short-term forecast of its grid and the ultraviolet index of its area, and for the days beyond them the mid-term forecast
 * of its two zones. A grid, area or zone shared by several places is taken once. A forecast the service does not give
 * (no data yet, the key, the day's calls) keeps the one before and is said in the log; running out of calls or a key
 * that is not accepted stops the run.
 */
export const refreshFor = Effect.fn("Weather.refreshFor")(function* (
  codes: Iterable<string>,
  mode: "stale" | "missing",
) {
  const source = yield* ForecastSource;
  const store = yield* WeatherStore;
  const now = yield* Clock.currentTimeMillis;
  const today = koreanNow(now).day;
  const done = { zones: 0, short: 0, uv: 0, mid: 0, failed: 0 };
  let links = yield* store.links;
  if (links.length === 0 && (yield* refreshZones())) {
    done.zones += 1;
    links = yield* store.links;
  }
  const wanted = wantedOf(codes, links);
  const shortBase = latestShortBase(now);
  const uvBase = latestUvBase(now);
  const tmFc = latestMidTmFc(now);
  let calls = 0;
  let halted = false;
  const guard = <A, E extends { readonly reason: string; readonly message: string }>(
    what: string,
    effect: Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      if (halted || calls >= MAX_CALLS_PER_RUN) return undefined;
      calls += 1;
      // failure-policy: a forecast that cannot be had is logged and counted, what is kept stays, and the next run asks again
      const result = yield* effect.pipe(Effect.result);
      if (result._tag === "Success") return result.success;
      done.failed += 1;
      if (result.failure.reason === "limit" || result.failure.reason === "key") halted = true;
      yield* Effect.logWarning(
        `${what} was not taken (${result.failure.reason}): ${result.failure.message}`,
      );
      return undefined;
    });

  const grids = new Map(wanted.regions.map((region) => [`${region.nx},${region.ny}`, region]));
  for (const region of grids.values()) {
    const kept = yield* store.short(region.nx, region.ny);
    if (kept !== undefined && (mode === "missing" || kept.base >= shortBase.base)) continue;
    const taken = yield* guard(
      `the short-term forecast of ${region.nx},${region.ny}`,
      source.short(region.nx, region.ny, shortBase),
    );
    if (taken === undefined) continue;
    yield* store.saveShort(region.nx, region.ny, mergeShort(kept, taken, today));
    done.short += 1;
  }
  const areas = new Map(wanted.regions.map((region) => [areaNoOf(region), region]));
  for (const areaNo of areas.keys()) {
    const kept = yield* store.uv(areaNo);
    if (kept !== undefined && (mode === "missing" || kept.base >= uvBase.base)) continue;
    const taken = yield* guard(
      `the ultraviolet index of ${areaNo}`,
      source.uv(areaNo, uvBase.time),
    );
    if (taken === undefined) continue;
    yield* store.saveUv(areaNo, mergeUv(kept, taken, today));
    done.uv += 1;
  }
  const cities = new Set<string>();
  const lands = new Set<string>();
  for (const region of wanted.regions) {
    const link = wanted.links.get(region.code);
    if (link === undefined) continue;
    cities.add(link.taRegId);
    if (link.landRegId !== undefined) lands.add(link.landRegId);
  }
  for (const regId of cities) {
    const kept = yield* store.midTa(regId);
    if (kept !== undefined && (mode === "missing" || kept.tmFc >= tmFc)) continue;
    const taken = yield* guard(`the mid-term temperatures of ${regId}`, source.midTa(regId, tmFc));
    if (taken === undefined) continue;
    yield* store.saveMidTa(taken);
    done.mid += 1;
  }
  for (const regId of lands) {
    const kept = yield* store.midLand(regId);
    if (kept !== undefined && (mode === "missing" || kept.tmFc >= tmFc)) continue;
    const taken = yield* guard(`the mid-term forecast of ${regId}`, source.midLand(regId, tmFc));
    if (taken === undefined) continue;
    yield* store.saveMidLand(taken);
    done.mid += 1;
  }
  const result: Weathered = done;
  return result;
});

/**
 * The Cron's work for the forecasts: takes what is stale for the places people live in and for the places of the outdoor
 * plans of the next ten days. A run that is not the first of its issue finds nothing stale and does nothing.
 */
export const refreshForecasts = Effect.fn("Weather.refreshForecasts")(
  function* () {
    const store = yield* WeatherStore;
    const reader = yield* OutdoorReader;
    const now = yield* Clock.currentTimeMillis;
    const today = koreanNow(now).day;
    const homes = yield* store.homeRegions;
    const outdoors = yield* reader.regions(today, addDaysTo(today, NOTICE_DAYS));
    const done = yield* refreshFor([...homes, ...outdoors], "stale");
    yield* Effect.logInfo(
      `weather: took ${done.short} short-term, ${done.uv} ultraviolet, ${done.mid} mid-term forecasts and ${done.zones} zone lists, ${done.failed} not taken`,
    );
    return done;
  },
  Effect.catchTag("StoreFailed", (failure) =>
    Effect.logError(`weather: the forecasts were not kept: ${failure.message}`).pipe(
      Effect.as<Weathered>({ zones: 0, short: 0, uv: 0, mid: 0, failed: 0 }),
    ),
  ),
);
