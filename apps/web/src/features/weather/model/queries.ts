import { queryOptions, useQuery } from "@tanstack/react-query";
import { Duration } from "effect";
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
  type Page,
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
 *
 * An empty answer for a place that is chosen is not a forecast but a server that has not taken the place yet: it is never
 * good for any time (`staleTime` 0, so a screen that opens or a reload reads it again) and it is read again every 30
 * seconds, six times, while the app is seen (the first minutes of a place just chosen), then every 10 minutes as the rest.
 */
const FORECAST_STALE = Duration.minutes(5);
const FORECAST_POLL = Duration.minutes(10);
const EMPTY_POLL = Duration.seconds(30);
const EMPTY_POLLS = 6;
const NO_DAYS: ReadonlyMap<string, WeatherDay> = new Map();
const NO_NOTICES: ReadonlyArray<RainNotice> = [];

const isEmpty = (data: Page<unknown> | undefined): boolean =>
  data !== undefined && data.items.length === 0;

/** The weather of the days for a place: its own key, so a place that is chosen never shows what was read for another or for none. */
export const weatherDaysOptions = (region: string | undefined) => ({
  queryKey: [...queryKeyOf(weatherDaysList, DAYS_INPUT), region ?? ""],
  queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
    call(weatherDaysList, DAYS_INPUT, signal),
  enabled: region !== undefined,
  staleTime: (query: { readonly state: { readonly data: Page<WeatherDay> | undefined } }) =>
    isEmpty(query.state.data) ? 0 : Duration.toMillis(FORECAST_STALE),
  refetchInterval: (query: {
    readonly state: {
      readonly data: Page<WeatherDay> | undefined;
      readonly dataUpdateCount: number;
    };
  }) =>
    isEmpty(query.state.data) && query.state.dataUpdateCount < EMPTY_POLLS
      ? Duration.toMillis(EMPTY_POLL)
      : Duration.toMillis(FORECAST_POLL),
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
});

const NOTICES_FRESH = {
  staleTime: Duration.toMillis(FORECAST_STALE),
  refetchInterval: Duration.toMillis(FORECAST_POLL),
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
} as const;

/** The place the person lives in, once chosen. The weather is read for it. */
export const useProfile = () =>
  useQuery({
    queryKey: queryKeyOf(profileGet),
    queryFn: ({ signal }) => call(profileGet, undefined, signal),
    staleTime: Duration.toMillis(FORECAST_STALE),
  });

const useDaysQuery = () => {
  const region = useProfile().data?.homeRegion;
  return useQuery(weatherDaysOptions(region));
};

/**
 * The weather of the days from today to ten days after it, by day. A weather that cannot be read is no weather: the
 * map is empty and nothing on the screen says why (the weather is never what a plan waits for).
 */
export const useWeatherDays = (): ReadonlyMap<string, WeatherDay> => {
  const items = useDaysQuery().data?.items;
  return useMemo(
    () => (items === undefined ? NO_DAYS : new Map(items.map((day) => [day.on, day]))),
    [items],
  );
};

/** Whether the weather of the chosen place is being read for the first time (or is read again for it, empty): the place of it shows it waits. */
export const useWeatherWaiting = (): boolean => {
  const query = useDaysQuery();
  return query.fetchStatus === "fetching" && (query.isPending || isEmpty(query.data));
};

/** The rain and snow expected for the outdoor plans of the next ten days, the ones left where they are included. */
export const useRainNotices = (): ReadonlyArray<RainNotice> => {
  const query = useQuery({
    queryKey: queryKeyOf(rainNoticesList, NOTICES_INPUT),
    queryFn: ({ signal }) => call(rainNoticesList, NOTICES_INPUT, signal),
    ...NOTICES_FRESH,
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
export const devicesOptions = queryOptions({
  queryKey: queryKeyOf(pushSubscriptionsList, DEVICES_INPUT),
  queryFn: ({ signal }) => call(pushSubscriptionsList, DEVICES_INPUT, signal),
});

export const useDevices = () => useQuery(devicesOptions);
