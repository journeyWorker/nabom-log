/** An outdoor plan before the hour the day begins is read from the next morning's forecast (weather.web.24). */
import { describe, expect, test } from "vite-plus/test";
import { forecastDayOf } from "~/features/weather/model/day-view.ts";

describe("weather.web.24: the forecast of a plan before the day begins", () => {
  test("weather.web.24: a time before the hour the day begins is read on the next calendar day, any other time on its own", () => {
    // the day begins at six: 01:00 is the next morning's, 06:00 and 19:30 are the day's own
    expect(forecastDayOf("2026-12-05", "01:00", 6)).toBe("2026-12-06");
    expect(forecastDayOf("2026-12-05", "05:59", 6)).toBe("2026-12-06");
    expect(forecastDayOf("2026-12-05", "06:00", 6)).toBe("2026-12-05");
    expect(forecastDayOf("2026-12-05", "19:30", 6)).toBe("2026-12-05");
    // a plan with no time, or a day that begins at midnight, is read on its own day
    expect(forecastDayOf("2026-12-05", undefined, 6)).toBe("2026-12-05");
    expect(forecastDayOf("2026-12-05", "01:00", 0)).toBe("2026-12-05");
    // the end of a month and of a year carry
    expect(forecastDayOf("2026-12-31", "02:00", 6)).toBe("2027-01-01");
  });
});
