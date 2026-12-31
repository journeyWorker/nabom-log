import { ForecastSource, ForecastSourceFailed } from "@nabom/application";
import {
  type KmaFailure,
  kmaItems,
  parseMidLand,
  parseMidTa,
  parseShort,
  parseUltraFcst,
  parseUltraNcst,
  parseUv,
  parseZones,
} from "@nabom/domain";
import { Duration, Effect, Layer, Result } from "effect";

const HOST = "https://apis.data.go.kr/1360000";
const ZONE_URL = "https://apis.data.go.kr/1360000/FcstZoneInfoService/getFcstZoneCd";

/** What one call may cost: the short-term forecast of a grid is about 300 KB in two pages, so more is not the service's answer. */
export interface ForecastLimits {
  readonly timeout: Duration.Duration;
  readonly maxBytes: number;
}
export const FORECAST_LIMITS: ForecastLimits = {
  timeout: Duration.seconds(10),
  maxBytes: 2 * 1024 * 1024,
};

/** What takes a page: the Worker's `fetch`. `signal` ends the request, and the reading of its body, when the time is up. */
export type FetchForecast = (
  url: string,
  init: { readonly signal: AbortSignal },
) => Promise<Response>;

const ROWS = 1000;
/** The short-term forecast of a grid has two pages in the evening; a third would not be the service's answer. */
const MAX_PAGES = 3;

const decoder = new TextDecoder();

/** The body as text, or nothing when it is larger than `maxBytes`: it is read piece by piece and given up at the limit. */
const readBounded = async (response: Response, maxBytes: number): Promise<string | undefined> => {
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > maxBytes) {
    await response.body?.cancel();
    return undefined;
  }
  const reader = response.body?.getReader();
  if (reader === undefined) return "";
  const pieces: Array<Uint8Array> = [];
  let size = 0;
  for (;;) {
    const piece = await reader.read();
    if (piece.done) break;
    size += piece.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    pieces.push(piece.value);
  }
  return pieces.map((each) => decoder.decode(each, { stream: true })).join("") + decoder.decode();
};

const failedOf = (failure: KmaFailure) =>
  new ForecastSourceFailed({
    message: failure.message,
    reason:
      failure.reason === "no-data" || failure.reason === "limit" || failure.reason === "key"
        ? failure.reason
        : "unavailable",
  });

const unavailable = (message: string) =>
  new ForecastSourceFailed({ message, reason: "unavailable" });

/**
 * The forecasts of the Korea Meteorological Administration through the open data portal (data.go.kr): one key serves the four
 * services. `serviceKey` is the key as the portal shows it decoded, and is encoded once here. It is never put in a message:
 * what a failure says is the service's own code and wording. `fetchPage` is the Worker's `fetch`; a test passes a service of its own.
 */
export const ForecastSourceKma = (
  serviceKey: string | undefined,
  fetchPage: FetchForecast,
  limits: ForecastLimits = FORECAST_LIMITS,
): Layer.Layer<ForecastSource> => {
  const page = (
    path: string,
    params: Readonly<Record<string, string | number>>,
  ): Effect.Effect<ReadonlyArray<unknown>, ForecastSourceFailed> =>
    serviceKey === undefined || serviceKey === ""
      ? Effect.fail(
          new ForecastSourceFailed({
            message: "no key for the weather service is set",
            reason: "key",
          }),
        )
      : Effect.tryPromise({
          try: async (): Promise<string | undefined> => {
            const query = Object.entries({ ...params, dataType: "JSON" })
              .map(([name, value]) => `${name}=${encodeURIComponent(String(value))}`)
              .join("&");
            const url = `${path.startsWith("https:") ? path : `${HOST}/${path}`}?serviceKey=${encodeURIComponent(serviceKey)}&${query}`;
            const response = await fetchPage(url, {
              signal: AbortSignal.timeout(Duration.toMillis(limits.timeout)),
            });
            if (!response.ok) throw new Error(`the weather service answered ${response.status}`);
            return readBounded(response, limits.maxBytes);
          },
          // the message is the error's own: a fetch error may name the address, so the key is taken out of it
          catch: (error) =>
            unavailable(
              error instanceof Error && error.name === "TimeoutError"
                ? `the weather service did not answer in ${Duration.toMillis(limits.timeout)} ms`
                : `the weather service could not be reached: ${
                    error instanceof Error
                      ? error.message
                          .replaceAll(serviceKey, "…")
                          .replaceAll(encodeURIComponent(serviceKey), "…")
                      : "unknown"
                  }`,
            ),
        }).pipe(
          Effect.filterOrFail(
            (text): text is string => text !== undefined,
            () => unavailable(`the weather service answered more than ${limits.maxBytes} bytes`),
          ),
          Effect.flatMap((text) => Effect.fromResult(Result.mapError(kmaItems(text), failedOf))),
        );

  /** Every page of an answer: it goes on while a page is full. A page with no data after the first is the end. */
  const pages = Effect.fn("ForecastSourceKma.pages")(function* (
    path: string,
    params: Readonly<Record<string, string | number>>,
  ) {
    const rows: Array<unknown> = [];
    for (let at = 1; at <= MAX_PAGES; at += 1) {
      const items = yield* page(path, { ...params, pageNo: at, numOfRows: ROWS }).pipe(
        at === 1
          ? (effect) => effect
          : Effect.catchTag("ForecastSourceFailed", (failure) =>
              failure.reason === "no-data" ? Effect.succeed([]) : Effect.fail(failure),
            ),
      );
      rows.push(...items);
      if (items.length < ROWS) break;
    }
    return rows;
  });

  const read = <A>(result: Result.Result<A, KmaFailure>) =>
    Effect.fromResult(Result.mapError(result, failedOf));

  return Layer.succeed(
    ForecastSource,
    ForecastSource.of({
      short: Effect.fn("ForecastSourceKma.short")(function* (nx, ny, base) {
        const items = yield* pages("VilageFcstInfoService_2.0/getVilageFcst", {
          base_date: base.date,
          base_time: base.time,
          nx,
          ny,
        });
        return yield* read(parseShort(items));
      }),
      ultraNow: Effect.fn("ForecastSourceKma.ultraNow")(function* (nx, ny, base) {
        const items = yield* page("VilageFcstInfoService_2.0/getUltraSrtNcst", {
          base_date: base.date,
          base_time: base.time,
          nx,
          ny,
          pageNo: 1,
          numOfRows: 100,
        });
        return yield* read(parseUltraNcst(items));
      }),
      ultraForecast: Effect.fn("ForecastSourceKma.ultraForecast")(function* (nx, ny, base) {
        const items = yield* page("VilageFcstInfoService_2.0/getUltraSrtFcst", {
          base_date: base.date,
          base_time: base.time,
          nx,
          ny,
          pageNo: 1,
          numOfRows: 100,
        });
        return yield* read(parseUltraFcst(items));
      }),
      uv: Effect.fn("ForecastSourceKma.uv")(function* (areaNo, time) {
        const items = yield* page("LivingWthrIdxServiceV5/getUVIdxV5", {
          areaNo,
          time,
          pageNo: 1,
          numOfRows: 10,
        });
        return yield* read(parseUv(items));
      }),
      midLand: Effect.fn("ForecastSourceKma.midLand")(function* (regId, tmFc) {
        const items = yield* page("MidFcstInfoService/getMidLandFcst", {
          regId,
          tmFc,
          pageNo: 1,
          numOfRows: 10,
        });
        return yield* read(parseMidLand(items, regId, tmFc));
      }),
      midTa: Effect.fn("ForecastSourceKma.midTa")(function* (regId, tmFc) {
        const items = yield* page("MidFcstInfoService/getMidTa", {
          regId,
          tmFc,
          pageNo: 1,
          numOfRows: 10,
        });
        return yield* read(parseMidTa(items, regId, tmFc));
      }),
      zones: pages(ZONE_URL, {}).pipe(Effect.map(parseZones)),
    }),
  );
};
