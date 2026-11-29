import {
  type FilterNode,
  parseQuery,
  PlanItemNotFound,
  WeatherSpec,
  type PushSubscription,
  type RainNotice,
} from "@nabom/contract";
import { dayOf, regionOf, weatherDays, type WeatherDay } from "@nabom/domain";
import { InputInvalid, type Plugin } from "@nabom/kernel";
import { Clock, Effect, Layer, Semaphore } from "effect";
import { DayStarts } from "../ports/day-starts.ts";
import { ForecastSource } from "../ports/forecast-source.ts";
import { NoticeStore } from "../ports/notice-store.ts";
import { OutdoorReader } from "../ports/outdoor-reader.ts";
import { PushPublicKey, PushStore } from "../ports/push-store.ts";
import { Weather } from "../ports/weather.ts";
import { WeatherStore } from "../ports/weather-store.ts";
import { ensureUltra, refreshFor, ULTRA_READ_MAX_AGE_MS } from "./forecasts.ts";
import { noticesOf, type NoticeRow } from "./notices.ts";

const dayRegistry = WeatherSpec.collections["weather-days"].query;

type DayCondition = { readonly operator: string; readonly value: string };

/** What a `where` of `weather-days` asks: the place, and conditions on the day. Anything else the registry has refused. */
const askedOf = (filter: FilterNode | undefined) => {
  const days: Array<DayCondition> = [];
  let region: string | undefined;
  const walk = (node: FilterNode): void => {
    if (node.kind === "and") node.nodes.forEach(walk);
    else if (node.kind === "compare" && node.field === "region") region = String(node.value);
    else if (node.kind === "compare" && node.field === "on")
      days.push({ operator: node.operator, value: String(node.value) });
  };
  if (filter !== undefined) walk(filter);
  return { region, days };
};

const holds = (on: string, condition: DayCondition): boolean =>
  condition.operator === "$eq"
    ? on === condition.value
    : condition.operator === "$lt"
      ? on < condition.value
      : condition.operator === "$lte"
        ? on <= condition.value
        : condition.operator === "$gt"
          ? on > condition.value
          : on >= condition.value;

const noticeView = (row: NoticeRow): RainNotice => ({
  id: row.id,
  plan: row.plan.ref,
  title: row.plan.title,
  on: row.notice.on,
  ...(row.plan.start === undefined ? {} : { start: row.plan.start }),
  ...(row.plan.end === undefined ? {} : { end: row.plan.end }),
  kind: row.notice.kind,
  source: row.notice.source,
  dismissed: row.state === "dismissed",
});

/**
 * The `weather` plugin: the weather the server keeps, the profile's place, the devices that take notifications and the
 * rain notices of the outdoor plans. What fills the forecasts is the Cron (`refreshForecasts`), and a place that is read
 * before the Cron has taken it is taken on the spot, once; a forecast that cannot be had is an empty list, never an error.
 */
export const weather = (): Plugin<
  "weather",
  Weather,
  | DayStarts
  | ForecastSource
  | NoticeStore
  | OutdoorReader
  | PushPublicKey
  | PushStore
  | WeatherStore
> => ({
  id: "weather",
  ports: [{ spec: WeatherSpec, tag: Weather }],
  layer: Layer.effect(
    Weather,
    Effect.gen(function* () {
      const store = yield* WeatherStore;
      const pushes = yield* PushStore;
      const notices = yield* NoticeStore;
      const publicKey = yield* PushPublicKey;
      const dayStarts = yield* DayStarts;
      const services = yield* Effect.context<
        DayStarts | ForecastSource | NoticeStore | OutdoorReader | WeatherStore
      >();
      const provide = Effect.provideContext(services);

      // one grid is taken by one reader at a time: the ones that come while it is being taken wait for it, then find it fresh
      const gates = new Map<string, Semaphore.Semaphore>();
      const gateOf = (key: string): Semaphore.Semaphore => {
        const known = gates.get(key);
        if (known !== undefined) return known;
        const made = Semaphore.makeUnsafe(1);
        gates.set(key, made);
        return made;
      };

      /** The days of a place from the person's today (D65: before their day begins it is still yesterday). */
      const daysOf = Effect.fn("Weather.daysOf")(function* (code: string, owner: string) {
        const region = regionOf(code);
        if (region === undefined) return [] as ReadonlyArray<WeatherDay>;
        const now = yield* Clock.currentTimeMillis;
        const today = dayOf(now, yield* dayStarts.of(owner));
        const read = Effect.gen(function* () {
          const links = yield* store.links;
          const link = links.find((each) => each.code === code);
          const short = yield* store.short(region.nx, region.ny);
          const uv = yield* store.uv(`${code}00000`);
          const land =
            link?.landRegId === undefined ? undefined : yield* store.midLand(link.landRegId);
          const ta = link === undefined ? undefined : yield* store.midTa(link.taRegId);
          const ultraNow = yield* store.ultraNow(region.nx, region.ny);
          const ultra = yield* store.ultra(region.nx, region.ny);
          return { short, uv, land, ta, ultraNow, ultra, linked: link !== undefined };
        });
        const fresh = (found: Effect.Success<typeof read>) =>
          found.short !== undefined &&
          found.linked &&
          found.ultraNow !== undefined &&
          found.ultra !== undefined &&
          now - Math.min(found.ultraNow.takenAt, found.ultra.takenAt) <= ULTRA_READ_MAX_AGE_MS;
        let found = yield* read;
        if (!fresh(found)) {
          // the ones that came at the same time wait here, and find what the first took
          found = yield* gateOf(`${region.nx},${region.ny}`).withPermit(
            Effect.gen(function* () {
              const again = yield* read;
              if (again.short === undefined || !again.linked)
                yield* provide(refreshFor([code], "missing"));
              yield* provide(ensureUltra(region));
              return yield* read;
            }),
          );
        }
        return weatherDays({
          today,
          short: found.short,
          uv: found.uv,
          midLand: found.land,
          midTa: found.ta,
          ultraNow: found.ultraNow,
          ultra: found.ultra,
          nowMs: now,
        });
      });

      return Weather.of({
        "weather-days.list": Effect.fn("Weather.listDays")(function* (call, input) {
          const parsed = yield* Effect.fromResult(parseQuery(dayRegistry, input));
          const asked = askedOf(parsed.filter);
          const region = asked.region ?? (yield* store.homeRegionOf(call.principal.id));
          if (region === undefined) return { items: [] };
          if (regionOf(region) === undefined)
            return yield* new InputInvalid({
              message: `${region} is not a city, county or district of the region table`,
              field: "where.region",
            });
          const days = (yield* daysOf(region, call.principal.id)).filter((day) =>
            asked.days.every((condition) => holds(day.on, condition)),
          );
          return { items: days.slice(0, parsed.limit) };
        }),
        "profiles.get": Effect.fn("Weather.getProfile")(function* (call) {
          const homeRegion = yield* store.homeRegionOf(call.principal.id);
          const dayStart = yield* dayStarts.of(call.principal.id);
          return {
            id: "me" as const,
            ...(homeRegion === undefined ? {} : { homeRegion }),
            dayStart,
          };
        }),
        "profiles.update": Effect.fn("Weather.updateProfile")(function* (call, input) {
          if (input.homeRegion === undefined && input.dayStart === undefined)
            return yield* new InputInvalid({
              message: "name what to change: homeRegion, dayStart or both",
              field: "/homeRegion",
            });
          if (input.dayStart !== undefined) yield* dayStarts.set(call.principal.id, input.dayStart);
          if (input.homeRegion !== undefined) {
            yield* store.setHomeRegion(call.principal.id, input.homeRegion);
            yield* daysOf(input.homeRegion, call.principal.id);
          }
          const homeRegion = yield* store.homeRegionOf(call.principal.id);
          return {
            id: "me" as const,
            ...(homeRegion === undefined ? {} : { homeRegion }),
            dayStart: yield* dayStarts.of(call.principal.id),
          };
        }),
        "push-subscriptions.list": Effect.fn("Weather.listDevices")(function* (call, input) {
          yield* Effect.fromResult(
            parseQuery(WeatherSpec.collections["push-subscriptions"].query, input),
          );
          const rows = yield* pushes.list(call.principal.id);
          const items: ReadonlyArray<PushSubscription> = rows
            .map((row) => ({ id: row.id, endpoint: row.endpoint }))
            .toSorted((a, b) => (a.endpoint < b.endpoint ? -1 : 1));
          return { items };
        }),
        "push-subscriptions.create": Effect.fn("Weather.addDevice")(function* (call, input) {
          const now = yield* Clock.currentTimeMillis;
          const row = yield* pushes.upsert(
            call.principal.id,
            { id: input.id, endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth },
            now,
          );
          return { id: row.id, endpoint: row.endpoint };
        }),
        "push-subscriptions.delete": Effect.fn("Weather.removeDevice")(function* (call, input) {
          yield* pushes.remove(call.principal.id, input.id);
          return { id: input.id };
        }),
        "rain-notices.list": Effect.fn("Weather.listNotices")(function* (call, input) {
          yield* Effect.fromResult(
            parseQuery(WeatherSpec.collections["rain-notices"].query, input),
          );
          const rows = yield* provide(noticesOf(call.principal.id));
          return { items: rows.map(noticeView) };
        }),
        "rain-notices.dismiss": Effect.fn("Weather.dismissNotice")(function* (call, input) {
          const rows = yield* provide(noticesOf(call.principal.id));
          const row = rows.find((each) => each.id === input.id);
          if (row === undefined)
            return yield* new PlanItemNotFound({ message: `no rain notice for ${input.id}` });
          const now = yield* Clock.currentTimeMillis;
          yield* notices.mark(call.principal.id, [row.stateKey], "dismissed", now);
          return noticeView({ ...row, state: "dismissed" });
        }),
        "push-key": Effect.fn("Weather.pushKey")(() =>
          Effect.succeed(publicKey.key === undefined ? {} : { publicKey: publicKey.key }),
        ),
      });
    }),
  ),
});
