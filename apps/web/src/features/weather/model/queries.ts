import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  call,
  profileGet,
  pushKeyGet,
  pushSubscriptionsList,
  queryKeyOf,
  rainNoticesList,
  weatherDaysList,
  type ListInput,
  type RainNotice,
  type WeatherDay,
} from "~/shared/api/index.ts";

/** The days from today to ten days after it: eleven, the collection's largest page. */
const DAYS_INPUT: ListInput = { limit: 11 };
const NOTICES_INPUT: ListInput = { limit: 50 };
const DEVICES_INPUT: ListInput = { limit: 20 };

/** A forecast is issued eight times a day: a read is good for a few minutes, and the screens ask again as they open. */
const FORECAST_STALE_MS = 5 * 60_000;
const NO_DAYS: ReadonlyMap<string, WeatherDay> = new Map();
const NO_NOTICES: ReadonlyArray<RainNotice> = [];

/** The place the person lives in, once chosen. The weather is read for it. */
export const useProfile = () =>
  useQuery({
    queryKey: queryKeyOf(profileGet),
    queryFn: ({ signal }) => call(profileGet, undefined, signal),
    staleTime: FORECAST_STALE_MS,
  });

/**
 * The weather of the days from today to ten days after it, by day. A weather that cannot be read is no weather: the
 * map is empty and nothing on the screen says why (the weather is never what a plan waits for).
 */
export const useWeatherDays = (): ReadonlyMap<string, WeatherDay> => {
  const query = useQuery({
    queryKey: queryKeyOf(weatherDaysList, DAYS_INPUT),
    queryFn: ({ signal }) => call(weatherDaysList, DAYS_INPUT, signal),
    staleTime: FORECAST_STALE_MS,
  });
  const items = query.data?.items;
  return useMemo(
    () => (items === undefined ? NO_DAYS : new Map(items.map((day) => [day.on, day]))),
    [items],
  );
};

/** The rain and snow expected for the outdoor plans of the next ten days, the ones left where they are included. */
export const useRainNotices = (): ReadonlyArray<RainNotice> => {
  const query = useQuery({
    queryKey: queryKeyOf(rainNoticesList, NOTICES_INPUT),
    queryFn: ({ signal }) => call(rainNoticesList, NOTICES_INPUT, signal),
    staleTime: FORECAST_STALE_MS,
  });
  return query.data?.items ?? NO_NOTICES;
};

/** The key a device subscribes with; none when this deployment has no key pair. */
export const usePushKey = () =>
  useQuery({
    queryKey: queryKeyOf(pushKeyGet),
    queryFn: ({ signal }) => call(pushKeyGet, undefined, signal),
    staleTime: Infinity,
  });

/** The devices of the person that take notifications. */
export const useDevices = () =>
  useQuery({
    queryKey: queryKeyOf(pushSubscriptionsList, DEVICES_INPUT),
    queryFn: ({ signal }) => call(pushSubscriptionsList, DEVICES_INPUT, signal),
  });
