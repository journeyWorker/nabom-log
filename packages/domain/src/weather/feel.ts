import { monthOfDay } from "../calendar.ts";

/** Winter is October to April, summer May to September: the months the two formulas of the weather service are used in. */
const isSummer = (day: string): boolean => {
  const month = Number(monthOfDay(day).slice(5, 7));
  return month >= 5 && month <= 9;
};

/** The wet-bulb temperature from the temperature and the humidity (Stull, 2011), which the summer formula uses. */
const wetBulb = (temp: number, humidity: number): number =>
  temp * Math.atan(0.151977 * Math.sqrt(humidity + 8.313659)) +
  Math.atan(temp + humidity) -
  Math.atan(humidity - 1.67633) +
  0.00391838 * humidity ** 1.5 * Math.atan(0.023101 * humidity) -
  4.686035;

/**
 * The feels-like temperature by the formulas the Korea Meteorological Administration publishes. The weather service gives
 * none, so it is worked out from the forecast. In winter (October to April) it is the wind chill, used when it is 10° or
 * less and the wind is 1.3 m/s or more; in summer (May to September) it is worked out from the temperature and the
 * humidity at every hour. Where the formula is not used there is none. Rounded to a tenth of a degree.
 */
export const feelsLike = (input: {
  readonly day: string;
  readonly temp: number | undefined;
  readonly wind: number | undefined;
  readonly humidity: number | undefined;
}): number | undefined => {
  const { temp, wind, humidity } = input;
  if (temp === undefined) return undefined;
  if (isSummer(input.day)) {
    if (humidity === undefined) return undefined;
    const tw = wetBulb(temp, humidity);
    const value =
      -0.2442 + 0.55399 * tw + 0.45535 * temp - 0.0022 * tw ** 2 + 0.00278 * tw * temp + 3.0;
    return Math.round(value * 10) / 10;
  }
  if (wind === undefined || temp > 10 || wind < 1.3) return undefined;
  const kmh = wind * 3.6;
  const wind16 = kmh ** 0.16;
  const value = 13.12 + 0.6215 * temp - 11.37 * wind16 + 0.3965 * wind16 * temp;
  return Math.round(value * 10) / 10;
};

/** The two degrees the feels-like temperature has to differ from the temperature by to be shown: the same number twice says nothing. A value to try and change. */
export const FEEL_SHOWN_DIFFERENCE = 2;

/** Whether the feels-like temperature is worth saying beside the temperature. */
export const feelShown = (temp: number, feel: number): boolean =>
  Math.abs(Math.round(feel) - Math.round(temp)) >= FEEL_SHOWN_DIFFERENCE;
