import { Result, Schema } from "effect";
import { addDaysTo } from "../calendar.ts";
import type {
  DayExtremes,
  MidLand,
  MidLandDay,
  MidPart,
  MidTa,
  Pty,
  ShortForecast,
  ShortHour,
  UltraForecastBody,
  UltraNowBody,
  UvForecast,
  UvPoint,
  Zone,
} from "./model.ts";

/**
 * Why the weather service gave nothing: `no-data` (code 03: it has no such issuance yet), `limit` (22: the day's calls are
 * used), `key` (30, 31, 32: the key is not registered, has run out or is not allowed), `error` (any other code), or
 * `unreadable` (what came was not the service's answer).
 */
export interface KmaFailure {
  readonly reason: "no-data" | "limit" | "key" | "error" | "unreadable";
  readonly message: string;
}

const Envelope = Schema.Struct({
  response: Schema.Struct({
    header: Schema.Struct({ resultCode: Schema.String, resultMsg: Schema.String }),
    body: Schema.optionalKey(Schema.Struct({ items: Schema.optionalKey(Schema.Unknown) })),
  }),
});

const decodeEnvelope = Schema.decodeUnknownResult(Schema.fromJsonString(Envelope));

const Items = Schema.Struct({ item: Schema.Array(Schema.Unknown) });
const decodeItems = Schema.decodeUnknownResult(Items);

const failure = (reason: KmaFailure["reason"], message: string): KmaFailure => ({
  reason,
  message,
});

/** The items of an answer of the weather service, or why there are none. A code other than `00` is never data. */
export const kmaItems = (text: string): Result.Result<ReadonlyArray<unknown>, KmaFailure> => {
  const answer = decodeEnvelope(text);
  if (Result.isFailure(answer))
    return Result.fail(failure("unreadable", "not the answer of the weather service"));
  const { header, body } = answer.success.response;
  switch (header.resultCode) {
    case "00": {
      const items = decodeItems(body?.items);
      return Result.isFailure(items)
        ? Result.fail(failure("no-data", "the answer has no items"))
        : Result.succeed(items.success.item);
    }
    case "03":
      return Result.fail(failure("no-data", header.resultMsg));
    case "22":
      return Result.fail(failure("limit", header.resultMsg));
    case "30":
    case "31":
    case "32":
      return Result.fail(failure("key", header.resultMsg));
    default:
      return Result.fail(failure("error", `${header.resultCode} ${header.resultMsg}`));
  }
};

/** A value of the forecast as a number: the service writes numbers as text, and a value of 900 or more in size is no value. */
const numberOf = (value: unknown): number | undefined => {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) < 900 ? n : undefined;
};

const intOf = (value: unknown): number | undefined => {
  const n = numberOf(value);
  return n === undefined ? undefined : Math.round(n);
};

const dayOfCompact = (compact: string): string =>
  `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;

const ShortItem = Schema.Struct({
  baseDate: Schema.String,
  baseTime: Schema.String,
  category: Schema.String,
  fcstDate: Schema.String,
  fcstTime: Schema.String,
  fcstValue: Schema.Unknown,
});
const decodeShortItem = Schema.decodeUnknownResult(ShortItem);

interface Cell {
  on: string;
  hour: number;
  values: Map<string, unknown>;
}

const PTY_VALUES = [0, 1, 2, 3, 4] as const;
const SKY_VALUES = [1, 3, 4] as const;

/** How many hours the value at `hour` stands for: three when the next one given is three later, else one. */
const spanOf = (hours: ReadonlyArray<number>, at: number): 1 | 3 => {
  const here = hours[at];
  const next = hours[at + 1];
  if (here !== undefined && next !== undefined) return next - here >= 3 ? 3 : 1;
  const before = hours[at - 1];
  return here !== undefined && before !== undefined && here - before >= 3 ? 3 : 1;
};

/**
 * The short-term forecast (`getVilageFcst`) of a grid, as hours: the rows of the answer are one value each (`TMP`, `POP`,
 * `PTY` …); they are put together by the hour. `TMN` and `TMX` are the lowest and highest of a day.
 */
export const parseShort = (
  items: ReadonlyArray<unknown>,
): Result.Result<ShortForecast, KmaFailure> => {
  const cells = new Map<string, Cell>();
  const lows = new Map<string, number>();
  const highs = new Map<string, number>();
  let base: string | undefined;
  for (const raw of items) {
    const row = decodeShortItem(raw);
    if (Result.isFailure(row))
      return Result.fail(failure("unreadable", "a row of the short-term forecast does not read"));
    const { baseDate, baseTime, category, fcstDate, fcstTime, fcstValue } = row.success;
    base ??= `${dayOfCompact(baseDate)}T${baseTime.slice(0, 2)}`;
    const on = dayOfCompact(fcstDate);
    if (category === "TMN" || category === "TMX") {
      const value = numberOf(fcstValue);
      if (value !== undefined) (category === "TMN" ? lows : highs).set(on, value);
      continue;
    }
    const hour = Number(fcstTime.slice(0, 2));
    const key = `${fcstDate}${fcstTime}`;
    const cell = cells.get(key) ?? { on, hour, values: new Map() };
    cell.values.set(category, fcstValue);
    cells.set(key, cell);
  }
  if (base === undefined)
    return Result.fail(failure("no-data", "the short-term forecast has no rows"));
  const sorted = [...cells.values()].toSorted((a, b) =>
    a.on === b.on ? a.hour - b.hour : a.on < b.on ? -1 : 1,
  );
  const hours: Array<ShortHour> = [];
  for (const cell of sorted) {
    const sameDay = sorted.filter((other) => other.on === cell.on).map((other) => other.hour);
    const temp = numberOf(cell.values.get("TMP"));
    const pop = intOf(cell.values.get("POP"));
    const pty = intOf(cell.values.get("PTY"));
    const sky = intOf(cell.values.get("SKY"));
    const wind = numberOf(cell.values.get("WSD"));
    const humidity = intOf(cell.values.get("REH"));
    const rain = cell.values.get("PCP");
    const snow = cell.values.get("SNO");
    const ptyValue = PTY_VALUES.find((each) => each === pty) ?? 0;
    const skyValue = SKY_VALUES.find((each) => each === sky);
    hours.push({
      on: cell.on,
      hour: cell.hour,
      span: spanOf(sameDay, sameDay.indexOf(cell.hour)),
      ...(temp === undefined ? {} : { temp }),
      ...(pop === undefined || pop < 0 || pop > 100 ? {} : { pop }),
      pty: ptyValue,
      ...(typeof rain === "string" && rain !== "강수없음" && rain !== "" ? { rain } : {}),
      ...(typeof snow === "string" && snow !== "적설없음" && snow !== "" ? { snow } : {}),
      ...(skyValue === undefined ? {} : { sky: skyValue }),
      ...(wind === undefined ? {} : { wind }),
      ...(humidity === undefined || humidity < 0 || humidity > 100 ? {} : { humidity }),
    });
  }
  const days = [...new Set([...lows.keys(), ...highs.keys()])].toSorted();
  const extremes: Array<DayExtremes> = days.map((on) => {
    const min = lows.get(on);
    const max = highs.get(on);
    return {
      on,
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
    };
  });
  return Result.succeed({ base, hours, extremes });
};

/** The precipitation type of the ultra-short-term services: 5 (drizzle), 6 (drizzle and sleet) and 7 (snow flurries) are rain, rain and snow, and snow. */
const ULTRA_PTY: ReadonlyMap<number, Pty> = new Map<number, Pty>([
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 3],
  [5, 1],
  [6, 2],
  [7, 3],
]);

const NO_RAIN = new Set(["", "0", "강수없음"]);

const UltraNcstItem = Schema.Struct({
  baseDate: Schema.String,
  baseTime: Schema.String,
  category: Schema.String,
  obsrValue: Schema.Unknown,
});
const decodeUltraNcstItem = Schema.decodeUnknownResult(UltraNcstItem);

/**
 * The ultra-short-term observation (`getUltraSrtNcst`) of a grid: one value a row, measured on the hour `base`. `T1H` is the
 * temperature, `REH` the humidity, `WSD` the wind, `RN1` the rain of the hour and `PTY` the precipitation type.
 */
export const parseUltraNcst = (
  items: ReadonlyArray<unknown>,
): Result.Result<UltraNowBody, KmaFailure> => {
  const values = new Map<string, unknown>();
  let base: string | undefined;
  for (const raw of items) {
    const row = decodeUltraNcstItem(raw);
    if (Result.isFailure(row))
      return Result.fail(failure("unreadable", "a row of the observation does not read"));
    base ??= `${dayOfCompact(row.success.baseDate)}T${row.success.baseTime.slice(0, 2)}`;
    values.set(row.success.category, row.success.obsrValue);
  }
  if (base === undefined) return Result.fail(failure("no-data", "the observation has no rows"));
  const temp = numberOf(values.get("T1H"));
  const humidity = intOf(values.get("REH"));
  const wind = numberOf(values.get("WSD"));
  const rain = values.get("RN1");
  const pty = ULTRA_PTY.get(intOf(values.get("PTY")) ?? 0) ?? 0;
  return Result.succeed({
    base,
    ...(temp === undefined ? {} : { temp }),
    ...(humidity === undefined || humidity < 0 || humidity > 100 ? {} : { humidity }),
    ...(wind === undefined ? {} : { wind }),
    ...(typeof rain === "string" && !NO_RAIN.has(rain) ? { rain } : {}),
    pty,
  });
};

/**
 * The ultra-short-term forecast (`getUltraSrtFcst`) of a grid: the six hours after the issue, one hour each. The service
 * words the issue as the hour (`1000`) though it is made at half past it.
 */
export const parseUltraFcst = (
  items: ReadonlyArray<unknown>,
): Result.Result<UltraForecastBody, KmaFailure> => {
  const cells = new Map<string, Cell>();
  let base: string | undefined;
  for (const raw of items) {
    const row = decodeShortItem(raw);
    if (Result.isFailure(row))
      return Result.fail(
        failure("unreadable", "a row of the ultra-short-term forecast does not read"),
      );
    const { baseDate, baseTime, category, fcstDate, fcstTime, fcstValue } = row.success;
    base ??= `${dayOfCompact(baseDate)}T${baseTime.slice(0, 2)}`;
    const key = `${fcstDate}${fcstTime}`;
    const cell = cells.get(key) ?? {
      on: dayOfCompact(fcstDate),
      hour: Number(fcstTime.slice(0, 2)),
      values: new Map(),
    };
    cell.values.set(category, fcstValue);
    cells.set(key, cell);
  }
  if (base === undefined)
    return Result.fail(failure("no-data", "the ultra-short-term forecast has no rows"));
  const hours = [...cells.values()]
    .toSorted((a, b) => (a.on === b.on ? a.hour - b.hour : a.on < b.on ? -1 : 1))
    .map((cell): ShortHour => {
      const temp = numberOf(cell.values.get("T1H"));
      const pop = intOf(cell.values.get("POP"));
      const sky = intOf(cell.values.get("SKY"));
      const wind = numberOf(cell.values.get("WSD"));
      const humidity = intOf(cell.values.get("REH"));
      const rain = cell.values.get("RN1");
      const skyValue = SKY_VALUES.find((each) => each === sky);
      return {
        on: cell.on,
        hour: cell.hour,
        span: 1,
        ...(temp === undefined ? {} : { temp }),
        ...(pop === undefined || pop < 0 || pop > 100 ? {} : { pop }),
        pty: ULTRA_PTY.get(intOf(cell.values.get("PTY")) ?? 0) ?? 0,
        ...(typeof rain === "string" && !NO_RAIN.has(rain) ? { rain } : {}),
        ...(skyValue === undefined ? {} : { sky: skyValue }),
        ...(wind === undefined ? {} : { wind }),
        ...(humidity === undefined || humidity < 0 || humidity > 100 ? {} : { humidity }),
        source: "ultra",
      };
    });
  return Result.succeed({ base, hours });
};

const decodeUvItem = Schema.decodeUnknownResult(Schema.Struct({ date: Schema.String }));

/** The ultraviolet index (`getUVIdxV5`) of an area: `h0`, `h3` … are the values at the hour of the issue and every third hour after it. */
export const parseUv = (items: ReadonlyArray<unknown>): Result.Result<UvForecast, KmaFailure> => {
  const first = items[0];
  const decoded = decodeUvItem(first);
  if (Result.isFailure(decoded) || typeof first !== "object" || first === null)
    return Result.fail(failure("no-data", "the ultraviolet index has no rows"));
  const { date } = decoded.success;
  if (!/^\d{10}$/.test(date))
    return Result.fail(failure("unreadable", "the ultraviolet index has no issue hour"));
  const baseDay = dayOfCompact(date);
  const baseHour = Number(date.slice(8, 10));
  const points: Array<UvPoint> = [];
  for (let ahead = 0; ahead <= 75; ahead += 3) {
    const value = intOf(Reflect.get(first, `h${ahead}`));
    if (value === undefined) continue;
    const total = baseHour + ahead;
    points.push({ on: addDaysTo(baseDay, Math.floor(total / 24)), hour: total % 24, value });
  }
  return Result.succeed({ base: `${baseDay}T${String(baseHour).padStart(2, "0")}`, points });
};

const tmFcDay = (tmFc: string): string => dayOfCompact(tmFc.slice(0, 8));

/** The mid-term land forecast (`getMidLandFcst`) of a zone: the days five to seven after the issue by halves, eight to ten by the day. */
export const parseMidLand = (
  items: ReadonlyArray<unknown>,
  regId: string,
  tmFc: string,
): Result.Result<MidLand, KmaFailure> => {
  const row = items[0];
  if (typeof row !== "object" || row === null)
    return Result.fail(failure("no-data", "the mid-term forecast has no rows"));
  const base = tmFcDay(tmFc);
  const partOf = (part: MidPart["part"], pop: string, text: string): MidPart | undefined => {
    const percent = intOf(Reflect.get(row, pop));
    const words = Reflect.get(row, text);
    const wording = typeof words === "string" && words !== "" ? words : undefined;
    return percent === undefined && wording === undefined
      ? undefined
      : {
          part,
          ...(percent === undefined || percent < 0 || percent > 100 ? {} : { pop: percent }),
          ...(wording === undefined ? {} : { text: wording }),
        };
  };
  const days: Array<MidLandDay> = [];
  for (let ahead = 5; ahead <= 10; ahead += 1) {
    const parts =
      ahead <= 7
        ? [
            partOf("am", `rnSt${ahead}Am`, `wf${ahead}Am`),
            partOf("pm", `rnSt${ahead}Pm`, `wf${ahead}Pm`),
          ]
        : [partOf("day", `rnSt${ahead}`, `wf${ahead}`)];
    const present = parts.filter((part) => part !== undefined);
    if (present.length > 0) days.push({ on: addDaysTo(base, ahead), parts: present });
  }
  return Result.succeed({ regId, tmFc, days });
};

/** The mid-term temperatures (`getMidTa`) of a city zone: the lowest and the highest of the days five to ten after the issue. */
export const parseMidTa = (
  items: ReadonlyArray<unknown>,
  regId: string,
  tmFc: string,
): Result.Result<MidTa, KmaFailure> => {
  const row = items[0];
  if (typeof row !== "object" || row === null)
    return Result.fail(failure("no-data", "the mid-term forecast has no rows"));
  const base = tmFcDay(tmFc);
  const days: Array<DayExtremes> = [];
  for (let ahead = 5; ahead <= 10; ahead += 1) {
    const min = numberOf(Reflect.get(row, `taMin${ahead}`));
    const max = numberOf(Reflect.get(row, `taMax${ahead}`));
    if (min !== undefined || max !== undefined)
      days.push({
        on: addDaysTo(base, ahead),
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
      });
  }
  return Result.succeed({ regId, tmFc, days });
};

const ZoneItem = Schema.Struct({
  regId: Schema.String,
  regName: Schema.String,
  regSp: Schema.String,
  regUp: Schema.String,
  lat: Schema.Finite,
  lon: Schema.Finite,
});
const decodeZoneItem = Schema.decodeUnknownResult(ZoneItem);

/** The zones of the forecast zone list (`getFcstZoneCd`) that the mid-term forecast is read by: land, local land and cities. */
export const parseZones = (items: ReadonlyArray<unknown>): ReadonlyArray<Zone> =>
  items.flatMap((raw) => {
    const row = decodeZoneItem(raw);
    if (Result.isFailure(row)) return [];
    const { regId, regName, regSp, regUp, lat, lon } = row.success;
    return regSp === "A" || regSp === "B" || regSp === "C"
      ? [{ regId, name: regName, sp: regSp, up: regUp, lat, lon }]
      : [];
  });
