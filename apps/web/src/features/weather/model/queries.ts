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

/**
 * How the forecast is kept fresh: it is issued eight times a day and the app is watched for hours, so while the app is
 * seen it is read again every 10 minutes (a hidden app does not poll), and a read older than 5 minutes is made again as
 * the app is come back to (the window or tab gets the focus or is shown) and as the connection returns. The answer
 * replaces what is shown in place: a value that did not change is the same value (structural sharing), so nothing is drawn
 * again, and the places of the weather are held (the date line's, the lines over the day's), so what changes is text.
 */
const FORECAST_STALE_MS = 5 * 60_000;
const FORECAST_POLL_MS = 10 * 60_000;
const FORECAST_FRESH = {
  staleTime: FORECAST_STALE_MS,
  refetchInterval: FORECAST_POLL_MS,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
} as const;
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
    ...FORECAST_FRESH,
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
    ...FORECAST_FRESH,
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
