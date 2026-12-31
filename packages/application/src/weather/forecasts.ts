import {
  addDaysTo,
  areaNoOf,
  koreanNow,
  latestMidTmFc,
  latestNcstBase,
  latestShortBase,
  latestUltraBase,
  latestUvBase,
  linkZones,
  mergeShort,
  mergeUv,
  type Region,
  REGIONS,
  regionOf,
  type RegionZones,
} from "@nabom/domain";
import { Clock, Duration, Effect } from "effect";
import { ForecastSource } from "../ports/forecast-source.ts";
import { OutdoorReader } from "../ports/outdoor-reader.ts";
import { WeatherStore } from "../ports/weather-store.ts";

/** How far ahead an outdoor plan is looked at for the weather: ten days. */
export const NOTICE_AHEAD = Duration.days(10);
/**
 * The most calls to the weather service one run makes (a Worker may make 50 subrequests on the free plan): what is left is
 * taken by the next run, ten minutes later, the most perishable first (the ultra-short-term, then the short-term, the
 * ultraviolet index, the mid-term).
 *
 * What the Cron (every ten minutes) asks of the service in a day, for G grids (a grid is a place people live in, or where an outdoor
 * plan is), the areas of the places A (about G) and Z mid-term zones, when nothing fails:
 *   - observation `getUltraSrtNcst`: one call an hour for each grid                  = 24 G
 *   - ultra-short-term `getUltraSrtFcst`: one call an hour for each grid             = 24 G
 *   - short-term `getVilageFcst`: eight issues, a second page in the evenings        <= 16 G
 *   - ultraviolet index: eight issues for each area                                  =  8 A
 *   - mid-term: one issue a day, rain and temperatures of each zone                  = 2 Z (<= 2 G)
 * so about 74 G calls a day. The portal gives 10,000 a day for each service (the brief; the three of the short-term
 * service share it if it is counted by service and not by operation: 10,000 / 64 = 156 grids, and the region table has
 * 256 places, so no deployment of a few hundred people reaches it, and a few people are a few hundred calls). Ten minutes
 * apart is not a call each: a run asks only for what is older than the issue it can have now, so a run between two issues
 * asks for nothing, and an issue that is not out yet (`no data`) is asked again by the next run. When the day's calls are used
 * (`limit`) or the key is refused the run stops, and what is kept stays.
 */
export const MAX_CALLS_PER_RUN = 45;
/** Calls in a row the weather service does not answer before the run stops asking. */
export const UNANSWERED_STOP = 3;
/** A grid whose ultra-short-term weather was taken longer ago than this is taken again when someone reads it (`weather-days`). */
export const ULTRA_READ_MAX_AGE = Duration.hours(1);

/** What a run did: how many of each it took (an observation and a forecast are one each), and how many the service refused or did not answer. */
export interface Weathered {
  readonly zones: number;
  readonly short: number;
  readonly ultra: number;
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

/** What counts a run's calls and what stops it: the budget of calls, and a service that said stop (`limit`, `key`). */
const takerOf = (done: { failed: number }) => {
  let calls = 0;
  let halted = false;
  // the service that does not answer is not asked on: after this many calls in a row that did not get through the run stops (the
  // next run, ten minutes on, asks again)
  let unanswered = 0;
  const guard = <A, E extends { readonly reason: string; readonly message: string }>(
    what: string,
    effect: Effect.Effect<A, E>,
  ) =>
    Effect.gen(function* () {
      if (halted || calls >= MAX_CALLS_PER_RUN) return undefined;
      calls += 1;
      // failure-policy: a forecast that cannot be had is logged and counted, what is kept stays, and the next run asks again
      const result = yield* effect.pipe(Effect.result);
      if (result._tag === "Success") {
        unanswered = 0;
        return result.success;
      }
      done.failed += 1;
      if (result.failure.reason === "limit" || result.failure.reason === "key") halted = true;
      // an issue that is not out yet (`no-data`) is an answer; a service that is down is not
      unanswered = result.failure.reason === "unavailable" ? unanswered + 1 : 0;
      if (unanswered >= UNANSWERED_STOP) halted = true;
      yield* Effect.logWarning(
        `${what} was not taken (${result.failure.reason}): ${result.failure.message}`,
      );
      return undefined;
    });
  return { guard };
};

type Guard = ReturnType<typeof takerOf>["guard"];

/**
 * Takes the observation and the ultra-short-term forecast of a grid, each when `stale` says the one kept is: the newest the
 * service can have now is asked for. A grid is taken whole or not: one that fails keeps the one before. How many it took.
 */
export const takeUltra = Effect.fn("Weather.takeUltra")(function* (
  region: Region,
  guard: Guard,
  stale: (
    kept: { readonly base: string; readonly takenAt: number } | undefined,
    latest: string,
  ) => boolean,
) {
  const source = yield* ForecastSource;
  const store = yield* WeatherStore;
  const now = yield* Clock.currentTimeMillis;
  const where = `${region.nx},${region.ny}`;
  let taken = 0;
  const ncst = latestNcstBase(now);
  const keptNow = yield* store.ultraNow(region.nx, region.ny);
  if (stale(keptNow, ncst.base)) {
    const got = yield* guard(
      `the observation of ${where}`,
      source.ultraNow(region.nx, region.ny, ncst),
    );
    if (got !== undefined) {
      yield* store.saveUltraNow(region.nx, region.ny, { ...got, takenAt: now });
      taken += 1;
    }
  }
  const fcst = latestUltraBase(now);
  const kept = yield* store.ultra(region.nx, region.ny);
  if (stale(kept, fcst.base)) {
    const got = yield* guard(
      `the ultra-short-term forecast of ${where}`,
      source.ultraForecast(region.nx, region.ny, fcst),
    );
    if (got !== undefined) {
      yield* store.saveUltra(region.nx, region.ny, { ...got, takenAt: now });
      taken += 1;
    }
  }
  return taken;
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
  live: Iterable<string> = codes,
) {
  const source = yield* ForecastSource;
  const store = yield* WeatherStore;
  const now = yield* Clock.currentTimeMillis;
  // the earliest day anyone is in is yesterday (a day begun late the evening before is still on after midnight, D65): what is
  // kept of the day before is kept
  const today = addDaysTo(koreanNow(now).day, -1);
  const done = { zones: 0, short: 0, ultra: 0, uv: 0, mid: 0, failed: 0 };
  let links = yield* store.links;
  if (links.length === 0 && (yield* refreshZones())) {
    done.zones += 1;
    links = yield* store.links;
  }
  const wanted = wantedOf(codes, links);
  const shortBase = latestShortBase(now);
  const uvBase = latestUvBase(now);
  const tmFc = latestMidTmFc(now);
  const taker = takerOf(done);
  const { guard } = taker;

  // the ultra-short-term only for the places that are looked at now: it reaches six hours
  const liveGrids = new Map(
    wantedOf(live, []).regions.map((region) => [`${region.nx},${region.ny}`, region]),
  );
  for (const region of liveGrids.values())
    done.ultra += yield* takeUltra(
      region,
      guard,
      (kept, latest) => kept === undefined || (mode === "stale" && kept.base < latest),
    );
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
 * What reading a place does for its ultra-short-term weather: a grid whose observation or forecast was taken more than an hour
 * ago (or never) is taken again on the spot. Failures are said in the log and the one kept is read.
 */
export const ensureUltra = Effect.fn("Weather.ensureUltra")(function* (region: Region) {
  const now = yield* Clock.currentTimeMillis;
  const { guard } = takerOf({ failed: 0 });
  return yield* takeUltra(
    region,
    guard,
    (kept) => kept === undefined || now - kept.takenAt > Duration.toMillis(ULTRA_READ_MAX_AGE),
  );
});

/**
 * The Cron's work for the forecasts (every ten minutes): takes what is stale for the places people live in and for the places
 * of the outdoor plans of the next ten days (the ultra-short-term: where people live and where an outdoor plan is today). A run
 * between two issues finds nothing stale and asks for nothing.
 */
export const refreshForecasts = Effect.fn("Weather.refreshForecasts")(
  function* () {
    const store = yield* WeatherStore;
    const reader = yield* OutdoorReader;
    const now = yield* Clock.currentTimeMillis;
    // the earliest day anyone is in is yesterday: before their day begins (D65) the calendar day is already the next
    const today = addDaysTo(koreanNow(now).day, -1);
    const homes = yield* store.homeRegions;
    const outdoors = yield* reader.regions(today, addDaysTo(today, Duration.toDays(NOTICE_AHEAD)));
    const outdoorToday = yield* reader.regions(today, addDaysTo(today, 1));
    const done = yield* refreshFor([...homes, ...outdoors], "stale", [...homes, ...outdoorToday]);
    yield* Effect.logInfo(
      `weather: took ${done.ultra} ultra-short-term, ${done.short} short-term, ${done.uv} ultraviolet, ${done.mid} mid-term forecasts and ${done.zones} zone lists, ${done.failed} not taken`,
    );
    return done;
  },
  Effect.catchTag("StoreFailed", (failure) =>
    Effect.logError(`weather: the forecasts were not kept: ${failure.message}`).pipe(
      Effect.as<Weathered>({ zones: 0, short: 0, ultra: 0, uv: 0, mid: 0, failed: 0 }),
    ),
  ),
);
