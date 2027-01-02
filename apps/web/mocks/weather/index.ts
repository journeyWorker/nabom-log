/**
 * The `weather` plugin as the mock server runs it, by the rules of `packages/application/src/weather/`: the weather of
 * the next ten days for a place (a made-up forecast: dry today, rain on the third day and on the ninth, by the short-term
 * hours and the mid-term halves, and this hour's observation as today's `now`, so that every line of the weather can be seen), the profile's place, devices, and the
 * rain notices of the outdoor plans, judged by the same `rainNoticeOf` the server asks. A place chosen with no forecast
 * (the server could not take one) is the empty list, never an error.
 */
import {
  failureParts,
  type FilterNode,
  parseQuery,
  PlanItemNotFound,
  WeatherSpec,
  type RainNotice,
} from "@nabom/contract";
import {
  addDaysTo,
  atOf,
  DEFAULT_DAY_START,
  dayOf,
  koreanNow,
  type MidLandDay,
  outdoorPlansOf,
  type RainForecast,
  rainNoticeOf,
  regionOf,
  type ShortHour,
  weatherDays,
} from "@nabom/domain";
import { Result } from "effect";
import { CURRENT_LOGIN } from "../account/index.ts";
import { implement, type Implementation } from "../outcome.ts";
import { Failed } from "../schedule.ts";
import type { MockState } from "../types.ts";

export { emptyWeather } from "./state.ts";

const registry = WeatherSpec.collections["weather-days"].query;
const dayOps = WeatherSpec.collections["weather-days"].operations;
const profileOps = WeatherSpec.collections.profiles.operations;
const deviceOps = WeatherSpec.collections["push-subscriptions"].operations;
const noticeOps = WeatherSpec.collections["rain-notices"].operations;
const NOTICE_DAYS = 10;

/** The place a `where` names, if it names one. */
const regionAsked = (node: FilterNode | undefined): string | undefined =>
  node === undefined
    ? undefined
    : node.kind === "compare" && node.field === "region"
      ? String(node.value)
      : node.kind === "and"
        ? node.nodes.map(regionAsked).find((region) => region !== undefined)
        : undefined;

const hoursOf = (today: string): ReadonlyArray<ShortHour> =>
  [0, 1, 2].flatMap((ahead) =>
    [0, 3, 6, 9, 12, 15, 18, 21].map((hour): ShortHour => {
      const wet = ahead === 2 && hour >= 9 && hour <= 18;
      return {
        on: addDaysTo(today, ahead),
        hour,
        span: 3,
        temp: 4 + (hour >= 9 && hour <= 15 ? 6 : 0) + ahead,
        pop: wet ? 80 : 10,
        pty: wet ? 1 : 0,
        sky: wet ? 4 : 1,
        wind: 1 + hour / 6,
        humidity: wet ? 85 : 45,
      };
    }),
  );

const midOf = (today: string): ReadonlyArray<MidLandDay> =>
  [3, 4, 5, 6, 7, 8, 9, 10].map((ahead): MidLandDay => {
    const wet = ahead === 9;
    return {
      on: addDaysTo(today, ahead),
      parts:
        ahead <= 7
          ? [
              { part: "am", pop: 20, text: "맑음" },
              { part: "pm", pop: 30, text: "구름많음" },
            ]
          : [{ part: "day", pop: wet ? 70 : 20, text: wet ? "비" : "맑음" }],
    };
  });

const forecastOf = (today: string): RainForecast => ({ hours: hoursOf(today), mid: midOf(today) });

const noticesOf = (state: MockState, today: string): ReadonlyArray<RainNotice> => {
  const home = state.weather.homeRegion;
  const forecast = forecastOf(today);
  const now = koreanNow(Date.now());
  return outdoorPlansOf({
    items: state.items,
    series: state.series,
    overrides: state.overrides,
    from: today,
    to: addDaysTo(today, NOTICE_DAYS),
    home,
  }).flatMap((plan) => {
    const found = rainNoticeOf(plan, forecast, now);
    return found === undefined
      ? []
      : [
          {
            id: plan.key,
            plan: plan.ref,
            title: plan.title,
            on: found.on,
            ...(plan.start === undefined ? {} : { start: plan.start }),
            ...(plan.end === undefined ? {} : { end: plan.end }),
            kind: found.kind,
            source: found.source,
            dismissed: state.weather.dismissed.includes(`${plan.key}|${atOf(plan)}`),
          },
        ];
  });
};

/** The day the person is in (D65), as the server's weather reads it: before the hour their day begins it is still yesterday. */
const today = (state: MockState): string =>
  dayOf(Date.now(), state.weather.dayStart ?? DEFAULT_DAY_START);

export const weatherImplementations: Readonly<Record<string, Implementation>> = {
  "weather-days.list": implement(dayOps.list, (state, input) => {
    const parsed = parseQuery(registry, input);
    if (Result.isFailure(parsed)) throw new Failed(failureParts(parsed.failure));
    const region = regionAsked(parsed.success.filter) ?? state.weather.homeRegion;
    if (region === undefined) return { data: { items: [] } };
    if (regionOf(region) === undefined)
      throw new Failed({
        code: "INPUT_INVALID",
        message: `${region} is not a city, county or district`,
        field: "/where/region",
      });
    const now = today(state);
    const forecast = forecastOf(now);
    const days = weatherDays({
      today: now,
      short: { base: `${now}T05`, hours: forecast.hours, extremes: [] },
      midLand: { regId: "mock", tmFc: `${now.replaceAll("-", "")}1800`, days: forecast.mid },
      // the observation of this hour (8° with a wind, dry), as the server keeps it: made on an hour of the calendar day of Korea, and it is today's `now` all the same: from midnight to six the person's today is yesterday's date
      ultraNow: {
        base: `${koreanNow(Date.now()).day}T${String(Math.floor(koreanNow(Date.now()).minute / 60)).padStart(2, "0")}`,
        temp: 8,
        humidity: 50,
        wind: 4,
        pty: 0,
        takenAt: Date.now(),
      },
      nowMs: Date.now(),
    });
    return { data: { items: days } };
  }),
  "profiles.get": (state) => ({
    data: {
      id: "me",
      ...(state.weather.homeRegion === undefined ? {} : { homeRegion: state.weather.homeRegion }),
      dayStart: state.weather.dayStart ?? 6,
    },
  }),
  "profiles.update": implement(profileOps.update, (state, input) => {
    if (input.homeRegion === undefined && input.dayStart === undefined)
      throw new Failed({
        code: "INPUT_INVALID",
        message: "name what to change: homeRegion, dayStart or both",
        field: "/homeRegion",
      });
    if (input.homeRegion !== undefined) state.weather.homeRegion = input.homeRegion;
    if (input.dayStart !== undefined) state.weather.dayStart = input.dayStart;
    return {
      data: {
        id: "me",
        ...(state.weather.homeRegion === undefined ? {} : { homeRegion: state.weather.homeRegion }),
        dayStart: state.weather.dayStart ?? 6,
      },
    };
  }),
  "push-subscriptions.list": (state) => ({
    data: {
      items: state.weather.devices.map(({ login, ...device }) => ({
        ...device,
        current: login === CURRENT_LOGIN,
      })),
    },
  }),
  "push-subscriptions.create": implement(deviceOps.create, (state, input) => {
    const { devices } = state.weather;
    let device = devices.find((each) => each.endpoint === input.endpoint);
    if (device === undefined) {
      device = { id: input.id, endpoint: input.endpoint };
      devices.push(device);
    }
    device.login = CURRENT_LOGIN;
    return { data: { id: device.id, endpoint: device.endpoint, current: true } };
  }),
  "push-subscriptions.delete": implement(deviceOps.delete, (state, input) => {
    state.weather.devices = state.weather.devices.filter((device) => device.id !== input.id);
    return { data: { id: input.id } };
  }),
  "rain-notices.list": (state) => ({ data: { items: noticesOf(state, today(state)) } }),
  "rain-notices.dismiss": implement(noticeOps.dismiss, (state, input) => {
    const now = today(state);
    const home = state.weather.homeRegion;
    const plan = outdoorPlansOf({
      items: state.items,
      series: state.series,
      overrides: state.overrides,
      from: now,
      to: addDaysTo(now, NOTICE_DAYS),
      home,
    }).find((each) => each.key === input.id);
    const notice = noticesOf(state, now).find((each) => each.id === input.id);
    if (plan === undefined || notice === undefined)
      throw new Failed(
        failureParts(new PlanItemNotFound({ message: `no rain notice for ${input.id}` })),
      );
    state.weather.dismissed.push(`${plan.key}|${atOf(plan)}`);
    return { data: { ...notice, dismissed: true } };
  }),
  "push-key": () => ({
    data: {
      publicKey:
        "BJnP977IHoXkuG1dDyTS7_wAjLoQblLikhgfsaNpso9KMVauS68_Lcbmx97SdSUnrmibhdnyRYCNRJyHBTOWgeE",
    },
  }),
};
