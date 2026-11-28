/**
 * The operations of the `weather` plugin the web sends: the weather of the next days, the profile's place, the devices
 * that take notifications, the rain notices of the outdoor plans. The inputs are the contract's own types
 * (`import type`); the paths follow its routes (ADR 0003), and `test/weather-operations.test.ts` holds each to them.
 *
 * None of the writes is a write of the outbox (`WRITE_OPERATIONS` has none of them). A device's notification address is
 * that device's own business and a place or a notice left where it is has meaning only against the forecast of now, so
 * each is sent when it is pressed, with `send`, and the screen says so when it could not go.
 */
import type {
  NewPushSubscription,
  Profile,
  ProfileChange,
  PushKey,
  PushSubscription,
  PushSubscriptionRef,
  RainNotice,
  RainNoticeRef,
} from "@nabom/contract";
import type { WeatherDay } from "@nabom/domain";
import { read, write, type ListInput, type Page } from "./operation.ts";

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
);
export const profileGet = read<void, Profile>("profiles.get", "GET", () => "/v1/profiles/me");
export const pushSubscriptionsList = read<ListInput, Page<PushSubscription>>(
  "push-subscriptions.list",
  "GET",
  () => "/v1/push-subscriptions",
);
export const rainNoticesList = read<ListInput, Page<RainNotice>>(
  "rain-notices.list",
  "GET",
  () => "/v1/rain-notices",
);
export const pushKeyGet = read<void, PushKey>("push-key", "GET", () => "/v1/push-key");

export const profilesUpdate = write<ProfileChange>(
  "profiles.update",
  "PATCH",
  (input) => `/v1/profiles/${input.id}`,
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
  (input) => `/v1/push-subscriptions/${input.id}`,
);
export const rainNoticesDismiss = write<RainNoticeRef>(
  "rain-notices.dismiss",
  "POST",
  (input) => `/v1/rain-notices/${encodeURIComponent(input.id)}/dismiss`,
);
