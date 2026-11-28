import type { Region } from "../regions.ts";
import type { RegionZones, Zone } from "./model.ts";

/**
 * The land zones the mid-term land forecast answers for: found by asking each zone of the list on 2026-11-28
 * (docs/design/service-v3/04-weather.md 2.4). A city whose land zone is not one of these (울릉군, the five islands of the
 * West Sea) has the mid-term temperatures and no mid-term rain: its rain notices come from the short-term forecast only.
 */
export const MID_LAND_ANSWERING: ReadonlySet<string> = new Set([
  "11B00000",
  "11D10000",
  "11D20000",
  "11C20000",
  "11C10000",
  "11F20000",
  "11F10000",
  "11H10000",
  "11H20000",
  "11G00000",
]);

/** Seoul's and Gyeonggi's land zones are answered together as `서울.인천.경기`. */
const SEOUL_INCHEON_GYEONGGI = "11B00000";
const SEOUL_LAND = "11B10000";
const GYEONGGI_LAND = "11B20000";

/** How far two places are, for choosing the nearer: degrees, with a degree of longitude shortened by the latitude. */
const distance = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): number =>
  Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180));

const nearest = (region: Region, zones: ReadonlyArray<Zone>): Zone | undefined =>
  zones.reduce<Zone | undefined>(
    (best, zone) =>
      best === undefined || distance(region, zone) < distance(region, best) ? zone : best,
    undefined,
  );

/** `서울특별시` is `서울`, `세종특별자치시` is `세종`: the name of the city zone of a metropolitan city. */
const metropolitanStem = (sido: string): string | undefined => {
  const stem = /^(.+?)(특별자치시|특별시|광역시)$/.exec(sido)?.[1];
  return stem;
};

/** `수원시 장안구` is `수원`, `고성군` is `고성`: the name a city zone would have. A district of a city has none (`동구`). */
const cityStem = (name: string): string | undefined => {
  const first = name.split(" ")[0] ?? name;
  return /(시|군)$/.test(first) && first.length > 1 ? first.slice(0, -1) : undefined;
};

/** The land zone of a city zone: the land zone (`A`) above it, with Seoul's and Gyeonggi's made one, if the forecast answers for it. */
const landOf = (zone: Zone, byId: ReadonlyMap<string, Zone>): string | undefined => {
  let up: Zone | undefined = zone;
  for (let steps = 0; up !== undefined && up.sp !== "A" && steps < 6; steps += 1)
    up = byId.get(up.up);
  if (up === undefined || up.sp !== "A") return undefined;
  const id =
    up.regId === SEOUL_LAND || up.regId === GYEONGGI_LAND ? SEOUL_INCHEON_GYEONGGI : up.regId;
  return MID_LAND_ANSWERING.has(id) ? id : undefined;
};

/**
 * Links each city, county and district of the region table to the zones of the mid-term forecast, from the zone list the
 * weather service gives. The rules, in order: a city or county is the city zone of the same name (the nearer when two
 * zones have it: the two 광주, the two 고성); a district of a metropolitan city is that city's zone (`서울`, `부산`); the rest
 * is the nearest city zone. The city zone is where the temperatures are read, and the land zone above it where the rain is.
 */
export const linkZones = (
  regions: ReadonlyArray<Region>,
  zones: ReadonlyArray<Zone>,
): ReadonlyArray<RegionZones> => {
  const byId = new Map(zones.map((zone) => [zone.regId, zone]));
  const cities = zones.filter((zone) => zone.sp === "C" && (zone.lat !== 0 || zone.lon !== 0));
  return regions.flatMap((region) => {
    const stem = cityStem(region.name);
    const named = stem === undefined ? [] : cities.filter((zone) => zone.name === stem);
    const metro = metropolitanStem(region.sido);
    const metropolitan = metro === undefined ? [] : cities.filter((zone) => zone.name === metro);
    const chosen = nearest(
      region,
      named.length > 0 ? named : metropolitan.length > 0 ? metropolitan : cities,
    );
    if (chosen === undefined) return [];
    const land = landOf(chosen, byId);
    return [
      {
        code: region.code,
        taRegId: chosen.regId,
        ...(land === undefined ? {} : { landRegId: land }),
      },
    ];
  });
};
