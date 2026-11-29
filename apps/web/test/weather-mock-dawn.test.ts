import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { weatherImplementations } from "../mocks/weather/index.ts";
import { seedState } from "../mocks/seed.ts";

/**
 * The mock server's weather reads the days from the day the person is in, as the server's does (D65): from midnight to six
 * that is still yesterday, so the first day it gives is the one the app's own today names, not the calendar's.
 */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

const firstDayAt = (korean: string): string | undefined => {
  vi.setSystemTime(new Date(`${korean}+09:00`));
  const state = seedState("2026-11-29");
  state.weather.homeRegion = "11440";
  const answer = weatherImplementations["weather-days.list"]?.(state, {
    where: {},
  } as never) as { data: { items: Array<{ on: string }> } };
  return answer.data.items[0]?.on;
};

test("from midnight to six the first weather day is yesterday's date, the person's today", () => {
  expect(firstDayAt("2026-11-30T00:30:00")).toBe("2026-11-29");
  expect(firstDayAt("2026-11-30T05:59:00")).toBe("2026-11-29");
});

test("from six it is the calendar's day", () => {
  expect(firstDayAt("2026-11-30T06:00:00")).toBe("2026-11-30");
  expect(firstDayAt("2026-11-30T12:00:00")).toBe("2026-11-30");
});
