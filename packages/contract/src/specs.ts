import { type AnyPortSpec, defineSetup, type Setup } from "@nabom/kernel";
import { AccountSpec } from "./account.ts";
import { AppSpec } from "./app.ts";
import { DataSpec } from "./data.ts";
import { HolidaySpec } from "./holiday.ts";
import { InsightSpec } from "./insight.ts";
import { RecordSpec } from "./record.ts";
import { RoutineSpec } from "./routine.ts";
import { ScheduleSpec } from "./schedule.ts";
import { TrialSpec } from "./trial.ts";
import { WeatherSpec } from "./weather.ts";

/** Every plugin that has a published port, and the spec of that port. A plugin that is not here is not a plugin. */
export const SPECS = {
  account: AccountSpec,
  app: AppSpec,
  data: DataSpec,
  holiday: HolidaySpec,
  insight: InsightSpec,
  record: RecordSpec,
  routine: RoutineSpec,
  schedule: ScheduleSpec,
  trial: TrialSpec,
  weather: WeatherSpec,
} as const;

export type PluginId = keyof typeof SPECS;

const isPluginId = (id: string): id is PluginId => Object.hasOwn(SPECS, id);

/** The options of each plugin a setup may turn on. A key that is not a plugin does not compile. */
export type PluginSetup = { readonly [Id in PluginId]?: object };

/** The product's choice of plugins. */
export const defineProductSetup = <const S extends PluginSetup>(
  plugins: S & Record<Exclude<keyof S, PluginId>, never>,
): Setup<S> => defineSetup(plugins);

/** The specs of the plugins a setup turned on, in the order of the setup. What the CLI and the generators fold. */
export const specsOf = (setup: Setup<PluginSetup>): ReadonlyArray<AnyPortSpec> =>
  Object.keys(setup.plugins)
    .filter(isPluginId)
    .map((id) => SPECS[id]);
