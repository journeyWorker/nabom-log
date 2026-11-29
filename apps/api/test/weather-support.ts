import { addDaysTo } from "@nabom/domain";
import { FIXED_NOW, setNow } from "../../../tools/test-support/api.ts";
import { as } from "./support.ts";
import type { StartedApi } from "../../../tools/test-support/api.ts";

/** What the weather service's key is in these tests. */
export const KMA_KEY = "test+key/with=chars";

/** Marks of a forecast that a test makes the fake service give. */
export interface Weather {
  /** A temperature for every hour. */
  temp: number;
  /** The rain of a day (`YYYY-MM-DD`): from and until which hour, and the chance. */
  rain: Map<string, { from: number; until: number; pop: number }>;
  /** The mid-term halves or days that are wet: `5Pm`, `6Am`, `8` … */
  midWet: Set<string>;
  /** The ultraviolet index at every hour. */
  uv: number;
  /** How the service answers: normally, with a result code, with a server error, or not at all. */
  mode: "normal" | "down" | "silent" | { readonly code: string };
  /** The hours the short-term forecast reaches from its issue (a long forecast has two pages). */
  reach: number;
  /** What the observation says: the temperature and the precipitation type (0 none, 1 rain). */
  nowTemp: number;
  nowPty: number;
  /** The wet hours of the ultra-short-term forecast, by `YYYY-MM-DDTHH` (Korean time): the chance of rain. */
  ultraRain: Map<string, number>;
}

export interface Call {
  readonly service: string;
  readonly params: URLSearchParams;
}

const compact = (day: string): string => day.replaceAll("-", "");

const envelope = (code: string, items?: ReadonlyArray<unknown>): Response =>
  Response.json({
    response: {
      header: { resultCode: code, resultMsg: code === "00" ? "NORMAL_SERVICE" : "NO_DATA" },
      ...(items === undefined
        ? {}
        : { body: { dataType: "JSON", items: { item: items }, pageNo: 1, numOfRows: 1000 } }),
    },
  });

const hh = (hour: number): string => String(hour).padStart(2, "0");

/** The short-term rows of a grid: every hour from the one after the issue, in the service's own shape (one value a row). */
const shortRows = (weather: Weather, date: string, time: string): ReadonlyArray<unknown> => {
  const start = Date.parse(
    `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${time.slice(0, 2)}:00:00Z`,
  );
  const rows: Array<unknown> = [];
  const days = new Set<string>();
  for (let ahead = 1; ahead <= weather.reach; ahead += 1) {
    const at = new Date(start + ahead * 3_600_000);
    const day = at.toISOString().slice(0, 10);
    const hour = at.getUTCHours();
    days.add(day);
    const wet = weather.rain.get(day);
    const raining = wet !== undefined && hour >= wet.from && hour < wet.until;
    const values: Record<string, string> = {
      TMP: String(weather.temp),
      UUU: "1",
      VVV: "1",
      VEC: "270",
      WSD: "5",
      SKY: raining ? "4" : "1",
      PTY: raining && wet.pop >= 60 ? "1" : "0",
      POP: String(raining ? wet.pop : 10),
      WAV: "0",
      PCP: "강수없음",
      REH: "50",
      SNO: "적설없음",
    };
    for (const [category, fcstValue] of Object.entries(values))
      rows.push({
        baseDate: date,
        baseTime: time,
        category,
        fcstDate: compact(day),
        fcstTime: `${hh(hour)}00`,
        fcstValue,
      });
  }
  for (const day of days) {
    rows.push({
      baseDate: date,
      baseTime: time,
      category: "TMN",
      fcstDate: compact(day),
      fcstTime: "0600",
      fcstValue: String(weather.temp - 3),
    });
    rows.push({
      baseDate: date,
      baseTime: time,
      category: "TMX",
      fcstDate: compact(day),
      fcstTime: "1500",
      fcstValue: String(weather.temp + 5),
    });
  }
  return rows;
};

/** The observation rows of a grid: one value a row, measured on the hour `time`. */
const ncstRows = (weather: Weather, date: string, time: string): ReadonlyArray<unknown> =>
  Object.entries({
    PTY: String(weather.nowPty),
    REH: "50",
    RN1: weather.nowPty === 0 ? "0" : "1.0",
    T1H: String(weather.nowTemp),
    UUU: "1",
    VEC: "270",
    VVV: "1",
    WSD: "5",
  }).map(([category, obsrValue]) => ({
    baseDate: date,
    baseTime: time,
    category,
    nx: 59,
    ny: 127,
    obsrValue,
  }));

/** The six hours of the ultra-short-term forecast issued at half past the hour of `time`: the service words its base as the hour. */
const ultraRows = (weather: Weather, date: string, time: string): ReadonlyArray<unknown> => {
  const start = Date.parse(
    `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${time.slice(0, 2)}:00:00Z`,
  );
  const rows: Array<unknown> = [];
  for (let ahead = 1; ahead <= 6; ahead += 1) {
    const at = new Date(start + ahead * 3_600_000);
    const day = at.toISOString().slice(0, 10);
    const hour = at.getUTCHours();
    const wet = weather.ultraRain.get(`${day}T${hh(hour)}`);
    const values: Record<string, string> = {
      LGT: "0",
      PTY: wet === undefined ? "0" : "1",
      POP: wet === undefined ? "0" : String(wet),
      REH: "50",
      RN1: wet === undefined ? "강수없음" : "1.0mm",
      SKY: wet === undefined ? "1" : "4",
      T1H: String(weather.nowTemp),
      UUU: "1",
      VEC: "270",
      VVV: "1",
      WSD: "5",
    };
    for (const [category, fcstValue] of Object.entries(values))
      rows.push({
        baseDate: date,
        baseTime: `${time.slice(0, 2)}00`,
        category,
        fcstDate: compact(day),
        fcstTime: `${hh(hour)}00`,
        fcstValue,
        nx: 59,
        ny: 127,
      });
  }
  return rows;
};

/** The ultraviolet row: `h0`, `h3` … `h75`; the last four are empty as the service leaves them. */
const uvRow = (weather: Weather, areaNo: string, time: string): unknown => ({
  code: "A07_2",
  areaNo,
  date: time,
  ...Object.fromEntries(
    Array.from({ length: 26 }, (_none, at) => [`h${at * 3}`, at < 22 ? String(weather.uv) : ""]),
  ),
});

const midLandRow = (weather: Weather, regId: string): unknown => {
  const fields: Record<string, unknown> = { regId };
  for (const half of ["5", "6", "7"])
    for (const part of ["Am", "Pm"]) {
      const wet = weather.midWet.has(`${half}${part}`);
      fields[`rnSt${half}${part}`] = wet ? 70 : 10;
      fields[`wf${half}${part}`] = wet ? "흐리고 비" : "맑음";
    }
  for (const day of ["8", "9", "10"]) {
    const wet = weather.midWet.has(day);
    fields[`rnSt${day}`] = wet ? 70 : 10;
    fields[`wf${day}`] = wet ? "흐리고 비" : "맑음";
  }
  return fields;
};

const midTaRow = (regId: string): unknown => ({
  regId,
  ...Object.fromEntries(
    [5, 6, 7, 8, 9, 10].flatMap((day) => [
      [`taMin${day}`, 1],
      [`taMax${day}`, 8],
    ]),
  ),
});

/**
 * The weather service as the tests see it: the four services of data.go.kr answered from `weather`, the zone list from
 * the real list (trimmed to what is read), the key checked as the portal checks it, and every call written down.
 */
export const fakeKma = (zones: string, now: () => number) => {
  const weather: Weather = {
    temp: 2,
    rain: new Map(),
    midWet: new Set(),
    uv: 3,
    mode: "normal",
    reach: 72,
    nowTemp: 4,
    nowPty: 0,
    ultraRain: new Map(),
  };
  const calls: Array<Call> = [];
  const fetch = (url: string): Promise<Response> => {
    const parsed = new URL(url);
    const service = parsed.pathname.split("/").at(-1) ?? "";
    const params = parsed.searchParams;
    calls.push({ service, params });
    if (weather.mode === "down")
      return Promise.resolve(new Response("bad gateway", { status: 502 }));
    if (weather.mode === "silent") return Promise.reject(new TypeError("the connection was reset"));
    if (typeof weather.mode === "object") return Promise.resolve(envelope(weather.mode.code));
    if (params.get("serviceKey") !== KMA_KEY) return Promise.resolve(envelope("30"));
    switch (service) {
      case "getVilageFcst": {
        const rows = shortRows(
          weather,
          params.get("base_date") ?? "",
          params.get("base_time") ?? "",
        );
        const page = Number(params.get("pageNo") ?? 1);
        const slice = rows.slice((page - 1) * 1000, page * 1000);
        return Promise.resolve(slice.length === 0 ? envelope("03") : envelope("00", slice));
      }
      case "getUltraSrtNcst":
        return Promise.resolve(
          envelope(
            "00",
            ncstRows(weather, params.get("base_date") ?? "", params.get("base_time") ?? ""),
          ),
        );
      case "getUltraSrtFcst":
        return Promise.resolve(
          envelope(
            "00",
            ultraRows(weather, params.get("base_date") ?? "", params.get("base_time") ?? ""),
          ),
        );
      case "getUVIdxV5":
        return Promise.resolve(
          envelope("00", [uvRow(weather, params.get("areaNo") ?? "", params.get("time") ?? "")]),
        );
      case "getMidLandFcst":
      case "getMidTa": {
        const tmFc = params.get("tmFc") ?? "";
        const issued = Date.parse(
          `${tmFc.slice(0, 4)}-${tmFc.slice(4, 6)}-${tmFc.slice(6, 8)}T18:00:00+09:00`,
        );
        // the service keeps the last 24 hours of its issues
        if (now() - issued > 24 * 3_600_000 || issued > now())
          return Promise.resolve(envelope("03"));
        const regId = params.get("regId") ?? "";
        return Promise.resolve(
          envelope("00", [service === "getMidTa" ? midTaRow(regId) : midLandRow(weather, regId)]),
        );
      }
      case "getFcstZoneCd":
        return Promise.resolve(
          new Response(zones, { headers: { "content-type": "application/json" } }),
        );
      default:
        return Promise.resolve(new Response("not found", { status: 404 }));
    }
  };
  return { weather, calls, fetch };
};

export type FakeKma = ReturnType<typeof fakeKma>;

/** The server's clock at a Korean wall-clock time of a day, for what is run in it. */
export const atKst = async <A>(day: string, time: string, run: () => Promise<A>): Promise<A> => {
  setNow(Date.parse(`${day}T${time}:00+09:00`));
  try {
    return await run();
  } finally {
    setNow(FIXED_NOW);
  }
};

/** The days a test is set on, from the day of the test clock: so no date is written in a test. */
export const daysFrom =
  (today: string) =>
  (ahead: number): string =>
    addDaysTo(today, ahead);

/** The rows of a table the tests read to see what the server kept. */
export const countOf = async (api: StartedApi, table: string): Promise<number> =>
  (await api.db.prepare(`SELECT count(*) AS n FROM ${table}`).first<{ n: number }>())?.n ?? 0;

/** A person's weather list: `GET`-like `QUERY /v1/weather-days`. */
export const weatherOf = (api: StartedApi, cookie: string, where: unknown = {}) =>
  as(api, cookie).query("/v1/weather-days", { where });
