import {
  AccessDenied,
  AuthExpired,
  type FilterNode,
  parseQuery,
  PlanItemNotFound,
  WeatherSpec,
  type PushSubscription,
  type RainNotice,
} from "@nabom/contract";
import { dayOf, regionOf, weatherDays, type Region, type WeatherDay } from "@nabom/domain";
import { InputInvalid, type Plugin } from "@nabom/kernel";
import { Clock, Duration, Effect, Layer, Semaphore } from "effect";
import { Background } from "../ports/background.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { ForecastSource } from "../ports/forecast-source.ts";
import { NoticeStore } from "../ports/notice-store.ts";
import { OutdoorReader } from "../ports/outdoor-reader.ts";
import { PushPublicKey, PushStore } from "../ports/push-store.ts";
import { Weather } from "../ports/weather.ts";
import { WeatherStore } from "../ports/weather-store.ts";
import { ensureUltra, refreshFor, ULTRA_READ_MAX_AGE } from "./forecasts.ts";
import { noticesOf, type NoticeRow } from "./notices.ts";

/** How long a place that was asked for is not asked for again, answered or not. */
const ASK_AGAIN_AFTER = Duration.minutes(5);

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
  | Background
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
      const background = yield* Background;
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
      // a grid that was asked for and still has no fresh forecast is not asked for again for a while (the negative cache): a
      // service that does not answer is not asked by every read (in this isolate: another is a few more calls, which the
      // Cron's own count bounds)
      const failedAt = new Map<string, number>();

      /** Asks for the weather of a place in the background, so a read never waits for the weather service. */
      const takeLater = Effect.fn("Weather.takeLater")(function* (code: string) {
        const region = regionOf(code);
        if (region === undefined) return;
        const now = yield* Clock.currentTimeMillis;
        const key = `${region.nx},${region.ny}`;
        const before = failedAt.get(key);
        if (before !== undefined && now - before < Duration.toMillis(ASK_AGAIN_AFTER)) return;
        yield* background.run(
          gateOf(key).withPermit(
            Effect.gen(function* () {
              const again = yield* readOf(region);
              if (again.short === undefined || !again.linked)
                yield* provide(refreshFor([code], "missing"));
              yield* provide(ensureUltra(region));
              const after = yield* readOf(region);
              const stamp = yield* Clock.currentTimeMillis;
              if (isFresh(after, stamp)) failedAt.delete(key);
              else failedAt.set(key, stamp);
            }),
          ),
        );
      });

      /** Whether what is kept is enough to answer with: the short-term forecast, the zone links and an ultra-short-term one taken within the hour. */
      const isFresh = (found: Effect.Success<ReturnType<typeof readOf>>, now: number): boolean =>
        found.short !== undefined &&
        found.linked &&
        found.ultraNow !== undefined &&
        found.ultra !== undefined &&
        now - Math.min(found.ultraNow.takenAt, found.ultra.takenAt) <=
          Duration.toMillis(ULTRA_READ_MAX_AGE);

      /** What is kept for a place: every forecast a day of it is made of. */
      const readOf = (region: Region) =>
        Effect.gen(function* () {
          const links = yield* store.links;
          const link = links.find((each) => each.code === region.code);
          const short = yield* store.short(region.nx, region.ny);
          const uv = yield* store.uv(`${region.code}00000`);
          const land =
            link?.landRegId === undefined ? undefined : yield* store.midLand(link.landRegId);
          const ta = link === undefined ? undefined : yield* store.midTa(link.taRegId);
          const ultraNow = yield* store.ultraNow(region.nx, region.ny);
          const ultra = yield* store.ultra(region.nx, region.ny);
          return { short, uv, land, ta, ultraNow, ultra, linked: link !== undefined };
        });

      /**
       * The days of a place from the person's today (D65: before their day begins it is still yesterday), from what is kept.
       * A place whose forecast is missing or old is asked for after the answer: this read is what there is, and the next has
       * the rest.
       */
      const daysOf = Effect.fn("Weather.daysOf")(function* (code: string, owner: string) {
        const region = regionOf(code);
        if (region === undefined) return [] as ReadonlyArray<WeatherDay>;
        const now = yield* Clock.currentTimeMillis;
        const today = dayOf(now, yield* dayStarts.of(owner));
        const found = yield* readOf(region);
        if (!isFresh(found, now)) yield* takeLater(code);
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
            // the place's weather is asked for after the answer: choosing a place does not wait for the weather service
            yield* takeLater(input.homeRegion);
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
            .map((row) => ({
              id: row.id,
              endpoint: row.endpoint,
              // a token has no login, and neither has a device kept before logins were written: neither is "this one"
              current: row.login !== undefined && row.login === call.principal.login,
            }))
            .toSorted((a, b) => (a.endpoint < b.endpoint ? -1 : 1));
          return { items };
        }),
        "push-subscriptions.create": Effect.fn("Weather.addDevice")(function* (call, input) {
          const login = call.principal.login;
          if (login === undefined)
            return yield* new AccessDenied({
              message: "a device takes notifications for the browser login that gives its address",
            });
          const now = yield* Clock.currentTimeMillis;
          const row = yield* pushes.upsert(
            call.principal.id,
            { id: input.id, endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth },
            login,
            now,
          );
          // the login was ended after this request was let in: ending it took its devices, and this one is not brought back
          if (row === undefined)
            return yield* new AuthExpired({ message: "the login ended: sign in again" });
          return { id: row.id, endpoint: row.endpoint, current: true };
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
