import {
  addDaysTo,
  atOf,
  dayNowOf,
  liveUltra,
  overlayUltra,
  outdoorPlansOf,
  type OutdoorPlan,
  type RainForecast,
  rainNoticeOf,
  type RainNotice,
  regionOf,
} from "@nabom/domain";
import { Clock, Duration, Effect } from "effect";
import type { NoticeState } from "../ports/notice-store.ts";
import { DayStarts } from "../ports/day-starts.ts";
import { NoticeStore } from "../ports/notice-store.ts";
import { OutdoorReader } from "../ports/outdoor-reader.ts";
import { WeatherStore } from "../ports/weather-store.ts";
import { NOTICE_AHEAD } from "./forecasts.ts";

/** A notice for one outdoor plan: what is expected, and what was done about it. */
export interface NoticeRow {
  readonly id: string;
  readonly plan: OutdoorPlan;
  readonly notice: RainNotice;
  /** `<plan key>|<at>`: what the state is kept by. */
  readonly stateKey: string;
  readonly state: NoticeState | undefined;
}

/**
 * What is expected for the forecast of each place: the short-term hours of its grid with the observation and the
 * ultra-short-term hours over them (the next six hours are judged from the newest), and the mid-term days of its land zone.
 */
const forecastOf = Effect.fn("Weather.forecastOf")(function* (code: string) {
  const store = yield* WeatherStore;
  const region = regionOf(code);
  if (region === undefined) return undefined;
  const now = yield* Clock.currentTimeMillis;
  const short = yield* store.short(region.nx, region.ny);
  const ultra = liveUltra(
    {
      now: yield* store.ultraNow(region.nx, region.ny),
      ultra: yield* store.ultra(region.nx, region.ny),
    },
    now,
  );
  const link = (yield* store.links).find((each) => each.code === code);
  const land = link?.landRegId === undefined ? undefined : yield* store.midLand(link.landRegId);
  const forecast: RainForecast = {
    hours: overlayUltra(short?.hours ?? [], ultra),
    mid: land?.days ?? [],
  };
  return forecast;
});

/**
 * The rain or snow expected for a person's outdoor plans in the next ten days, nearest first, with what was done about each.
 * The same function the app asks (`rainNoticeOf`), over the forecasts the server keeps. A plan with no place of its own and
 * no place the person lives in has no weather to read, and none is expected for it.
 */
export const noticesOf = Effect.fn("Weather.notices")(function* (owner: string) {
  const store = yield* WeatherStore;
  const reader = yield* OutdoorReader;
  const noticeStore = yield* NoticeStore;
  const now = yield* Clock.currentTimeMillis;
  const dayStart = yield* (yield* DayStarts).of(owner);
  // the person's today (D65): early in the morning before their day begins it is still yesterday
  const today = dayNowOf(now, dayStart);
  const to = addDaysTo(today.day, Duration.toDays(NOTICE_AHEAD));
  const facts = yield* reader.read(owner, today.day, to);
  const home = yield* store.homeRegionOf(owner);
  const plans = outdoorPlansOf({ ...facts, from: today.day, to, home, dayStart });
  const states = yield* noticeStore.states(owner);
  const forecasts = new Map<string, RainForecast | undefined>();
  const rows: Array<NoticeRow> = [];
  for (const plan of plans) {
    if (!forecasts.has(plan.region)) forecasts.set(plan.region, yield* forecastOf(plan.region));
    const forecast = forecasts.get(plan.region);
    const notice = forecast === undefined ? undefined : rainNoticeOf(plan, forecast, today);
    if (notice === undefined) continue;
    const id = plan.key;
    const stateKey = `${id}|${atOf(plan)}`;
    rows.push({ id, plan, notice, stateKey, state: states.get(stateKey) });
  }
  return rows.toSorted((a, b) =>
    a.notice.on === b.notice.on
      ? (a.plan.start ?? "").localeCompare(b.plan.start ?? "")
      : a.notice.on < b.notice.on
        ? -1
        : 1,
  );
});
