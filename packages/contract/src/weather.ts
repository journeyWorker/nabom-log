import {
  Day,
  PlanItemId,
  RegionCode,
  ChosenRegion,
  DayStart,
  SeriesId,
  Time,
  Title,
  WeatherDay,
} from "@nabom/domain";
import { definePort, idSchema, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Schema } from "effect";
import { PlanItemNotFound } from "./errors.ts";
import { QueryInvalid } from "./failures.ts";
import { AUTH_ERRORS, WRITE_AUTH_ERRORS } from "./operation-errors.ts";

/**
 * You: the one profile a person has. It holds the city, county or district the weather is read for, and the hour the
 * person's day begins at: "today" changes then, and the hours before it are yesterday's (D65).
 */
export const ProfileId = Schema.Literal("me");
export const Profile = Schema.Struct({
  id: ProfileId,
  /** The 시·군·구 the person lives in (a code of the region table), once chosen; the weather is read for it. */
  homeRegion: Schema.optionalKey(RegionCode),
  /** The hour the day begins at, a whole hour from 0 to 23 in Korean time; always given, 6 until it is chosen. */
  dayStart: DayStart,
});
export type Profile = typeof Profile.Type;

/** What is changed: the place, the hour, or both. What is not sent stays as it is. */
export const ProfileChange = Schema.Struct({
  id: ProfileId,
  homeRegion: Schema.optionalKey(ChosenRegion),
  dayStart: Schema.optionalKey(DayStart),
});
export type ProfileChange = typeof ProfileChange.Type;

export const PushSubscriptionId = idSchema("psb");

/** A device that takes notifications. `endpoint` is where the push service of its browser is reached. */
export const PushSubscription = Schema.Struct({
  id: PushSubscriptionId,
  endpoint: Schema.String,
  /** Whether it is kept for the login that is asking; a device kept for another login, or for none, is not. */
  current: Schema.Boolean,
});
export type PushSubscription = typeof PushSubscription.Type;

const Base64Url = (min: number, max: number) =>
  Schema.String.check(Schema.isPattern(new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`)));

/**
 * What the browser gives when a person allows notifications: the address (`endpoint`, https) and the two keys the
 * messages are encrypted for. The same endpoint is one line: giving it again replaces the keys.
 */
export const NewPushSubscription = Schema.Struct({
  id: PushSubscriptionId,
  endpoint: Schema.String.check(Schema.isPattern(/^https:\/\/\S+$/), Schema.isMaxLength(2048)),
  p256dh: Base64Url(80, 100),
  auth: Base64Url(20, 24),
});
export type NewPushSubscription = typeof NewPushSubscription.Type;

export const PushSubscriptionRef = Schema.Struct({ id: PushSubscriptionId });
export type PushSubscriptionRef = typeof PushSubscriptionRef.Type;

/** The public key a device subscribes with; none when this deployment has not been given a key pair. */
export const PushKey = Schema.Struct({ publicKey: Schema.optionalKey(Schema.String) });
export type PushKey = typeof PushKey.Type;

/** The plan a notice is about: a plan item, or one day of a repeat. */
export const RainNoticePlan = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("item"), id: PlanItemId }),
  Schema.Struct({ kind: Schema.Literal("occurrence"), seriesId: SeriesId, date: Day }),
]);
export type RainNoticePlan = typeof RainNoticePlan.Type;

/**
 * Rain or snow expected for an outdoor plan in the next ten days. `id` is what the plan is known by: the id of the plan
 * item, or `<series id>~<day>` for a day of a repeat. `on` is the day the weather is expected (the plan's own day, or one
 * of its days when it spans several); `start` and `end` are the plan's own time, when it has one. `source` is the forecast that says it: the short-term forecast
 * (hours) or the mid-term one (halves of a day). `dismissed` is that the person said to leave the plan where it is: the
 * umbrella stays on the plan, the line does not come back.
 */
export const RainNotice = Schema.Struct({
  id: Schema.String,
  plan: RainNoticePlan,
  title: Title,
  on: Day,
  start: Schema.optionalKey(Time),
  end: Schema.optionalKey(Time),
  kind: Schema.Literals(["rain", "snow", "both"]),
  source: Schema.Literals(["short", "mid"]),
  dismissed: Schema.Boolean,
});
export type RainNotice = typeof RainNotice.Type;

export const RainNoticeRef = Schema.Struct({ id: Schema.String });
export type RainNoticeRef = typeof RainNoticeRef.Type;

const person = {
  schemaVersion: "1.0",
  completion: "now",
  audience: ["member"],
  surfaces: ["http", "cli", "mcp"],
  idempotency: "none",
  key: "none",
} as const;

/** A device's own business (its notification address and keys, the key it subscribes with): nothing a CLI or an MCP client has. */
const device = { ...person, surfaces: ["http"] } as const;

/**
 * The `weather` plugin's port: the weather the server keeps from the Korea Meteorological Administration, the city,
 * county or district a person lives in, the devices that take notifications, and the rain and snow expected for outdoor
 * plans. The server takes the forecasts after each issue (short-term, ultraviolet, mid-term) and keeps them; a device
 * never calls the weather service. Where there is no forecast a read is empty, not an error: the weather is never what a
 * plan waits for. Notices are the only notifications: heat, cold and ultraviolet are lines in the app from the hours of
 * `weather-days` (`outdoorLineOf`).
 *
 * `QUERY /v1/weather-days` takes `{ where: { on, region } }`: the days from today to ten days after it, for `region` (a
 * code of the region table) or, when it is not named, the person's own `homeRegion`.
 */
export const WeatherSpec = definePort("weather/Weather", {
  version: 1,
  stability: "alpha",
  suite: "weather/Weather@1",
  collections: {
    "weather-days": {
      id: Day,
      item: WeatherDay,
      query: {
        where: {
          on: { type: "date", operators: ["$eq", "$lt", "$lte", "$gt", "$gte"] },
          region: { type: "string", operators: ["$eq"] },
        },
        sort: ["on"],
        include: [],
        maxLimit: 11,
      },
      operations: {
        list: {
          ...person,
          effect: "read",
          summary:
            "The weather of the days from today to ten days after it, for a place or your own: hours of the short-term forecast, halves of the mid-term one",
          errors: [...AUTH_ERRORS, QueryInvalid, InputInvalid, StoreFailed],
          examples: ['nabom weather-day list --filter \'{"region":"11440"}\' --json'],
        },
      },
    },
    profiles: {
      id: ProfileId,
      item: Profile,
      operations: {
        get: {
          ...person,
          effect: "read",
          summary:
            "Your profile: the city, county or district you live in, and the hour your day begins at",
          errors: [...AUTH_ERRORS, StoreFailed],
          examples: ["nabom profile get --id me --json"],
        },
        update: {
          ...person,
          effect: "write",
          summary:
            "Choose the city, county or district you live in (the weather is read for it, and an outdoor plan with no place of its own is judged by it) and the hour your day begins at (today changes then; what was written keeps its day). Send one or both",
          input: ProfileChange,
          output: Profile,
          errors: [...WRITE_AUTH_ERRORS, InputInvalid, StoreFailed],
          examples: [],
        },
      },
    },
    "push-subscriptions": {
      id: PushSubscriptionId,
      item: PushSubscription,
      query: { where: {}, sort: ["endpoint"], include: [], maxLimit: 20 },
      operations: {
        list: {
          ...device,
          effect: "read",
          summary: "The devices of yours that take notifications",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: [],
        },
        create: {
          ...device,
          effect: "write",
          summary:
            "Let a device take notifications: the browser's address and keys, kept for the login that sends them (a browser login is needed); the same address is one line and gives its keys again",
          input: NewPushSubscription,
          output: PushSubscription,
          errors: [...WRITE_AUTH_ERRORS, InputInvalid, StoreFailed],
          examples: [],
        },
        delete: {
          ...device,
          effect: "destructive",
          summary: "Stop notifications to a device",
          input: PushSubscriptionRef,
          output: PushSubscriptionRef,
          errors: [...WRITE_AUTH_ERRORS, StoreFailed],
          examples: [],
        },
      },
    },
    "rain-notices": {
      id: Schema.String,
      item: RainNotice,
      query: { where: {}, sort: ["on"], include: [], maxLimit: 50 },
      operations: {
        list: {
          ...person,
          effect: "read",
          summary:
            "The rain and snow expected for your outdoor plans in the next ten days, with the ones you said to leave where they are",
          errors: [...AUTH_ERRORS, QueryInvalid, StoreFailed],
          examples: ["nabom rain-notice list --json"],
        },
        dismiss: {
          ...person,
          effect: "write",
          on: "item",
          summary:
            "Leave the plan where it is: its line does not come back and no notification is sent for it as it is now; a new day or time asks again",
          input: RainNoticeRef,
          output: RainNotice,
          errors: [...WRITE_AUTH_ERRORS, InputInvalid, PlanItemNotFound, StoreFailed],
          examples: [],
        },
      },
    },
  },
  operations: {
    "push-key": {
      ...device,
      effect: "read",
      summary: "The public key a device subscribes to notifications with",
      output: PushKey,
      errors: [...AUTH_ERRORS, StoreFailed],
      examples: [],
    },
  },
});
