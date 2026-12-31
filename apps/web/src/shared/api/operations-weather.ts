/**
 * The operations of the `weather` plugin the web sends: the weather of the next days, the profile's place, the devices
 * that take notifications, the rain notices of the outdoor plans. The inputs are the contract's own types
 * (`import type`), the answers of the reads are checked with its output Schemas; the paths follow its routes
 * (ADR 0003), and `test/weather-operations.test.ts` holds each to them.
 *
 * None of the writes is a write of the outbox (`WRITE_OPERATIONS` has none of them). A device's notification address is
 * that device's own business and a place or a notice left where it is has meaning only against the forecast of now, so
 * each is sent when it is pressed, with `send`, and the screen says so when it could not go.
 */
import {
  Profile,
  PushKey,
  PushSubscription,
  RainNotice,
  type NewPushSubscription,
  type ProfileChange,
  type PushSubscriptionRef,
  type RainNoticeRef,
} from "@nabom/contract";
import { WeatherDay } from "@nabom/domain";
import { asText, pageOf, read, write, type ListInput, type Page } from "./operation.ts";

export type {
  NewPushSubscription,
  Profile,
  ProfileChange,
  PushKey,
  PushSubscription,
  PushSubscriptionRef,
  RainNotice,
  RainNoticeRef,
  WeatherDay,
};

export const weatherDaysList = read<ListInput, Page<WeatherDay>>(
  "weather-days.list",
  "QUERY",
  () => "/v1/weather-days",
  pageOf(WeatherDay),
);
export const profileGet = read<void, Profile>(
  "profiles.get",
  "GET",
  () => "/v1/profiles/me",
  Profile,
);
export const pushSubscriptionsList = read<ListInput, Page<PushSubscription>>(
  "push-subscriptions.list",
  "GET",
  () => "/v1/push-subscriptions",
  pageOf(PushSubscription),
);
export const rainNoticesList = read<ListInput, Page<RainNotice>>(
  "rain-notices.list",
  "GET",
  () => "/v1/rain-notices",
  pageOf(RainNotice),
);
export const pushKeyGet = read<void, PushKey>("push-key", "GET", () => "/v1/push-key", PushKey);

export const profilesUpdate = write<ProfileChange>(
  "profiles.update",
  "PATCH",
  (input) => `/v1/profiles/${asText(input.id)}`,
  (input) => input,
);
export const pushSubscriptionsCreate = write<NewPushSubscription>(
  "push-subscriptions.create",
  "POST",
  () => "/v1/push-subscriptions",
  (input) => input,
);
export const pushSubscriptionsDelete = write<PushSubscriptionRef>(
  "push-subscriptions.delete",
  "DELETE",
  (input) => `/v1/push-subscriptions/${asText(input.id)}`,
);
export const rainNoticesDismiss = write<RainNoticeRef>(
  "rain-notices.dismiss",
  "POST",
  (input) => `/v1/rain-notices/${encodeURIComponent(asText(input.id))}/dismiss`,
);
