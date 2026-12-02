/** The mock server's memory: kept in `localStorage` in the browser (a reload keeps it), in plain memory in a test. */
import { emotionsOf } from "@nabom/domain";
import { emptyData } from "./data/state.ts";
import { emptyAccount } from "./account/index.ts";
import { emptyRecord } from "./record/seed.ts";
import { emptyRoutine } from "./routine/index.ts";
import { seedState } from "./seed.ts";
import { emptyWeather } from "./weather/index.ts";
import type { MockState } from "./types.ts";

export type { MockState } from "./types.ts";

const KEY = "nabom.mock.db.v3";
let state: MockState | undefined;

const hasStorage = (): boolean => typeof localStorage !== "undefined";

export const getState = (today: string): MockState => {
  if (state !== undefined) return state;
  const stored = hasStorage() ? localStorage.getItem(KEY) : null;
  state = stored === null ? seedState(today) : (JSON.parse(stored) as MockState);
  // a state kept before the `data` plugin was mocked has none
  state.data ??= emptyData();
  state.account ??= emptyAccount();
  state.weather ??= emptyWeather();
  state.orders ??= [];
  // a state kept before the six emotions came holds the first eight: the six stand where the server places them
  state.record.emotions = [...emotionsOf(state.record.emotions).values()];
  return state;
};

export const save = (): void => {
  if (state !== undefined && hasStorage()) localStorage.setItem(KEY, JSON.stringify(state));
};

export const resetState = (today: string, empty = false): MockState => {
  const fresh = seedState(today);
  state = empty
    ? {
        ...fresh,
        items: [],
        series: [],
        overrides: [],
        orders: [],
        routine: emptyRoutine(),
        record: emptyRecord(),
        data: emptyData(),
        account: emptyAccount(),
        feedback: [],
        weather: emptyWeather(),
        applied: {},
      }
    : fresh;
  save();
  return state;
};
