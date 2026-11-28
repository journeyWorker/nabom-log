import {
  account,
  app,
  data,
  holiday,
  insight,
  record,
  routine,
  schedule,
  trial,
  weather,
} from "@nabom/application";
import { setup } from "@nabom/contract";
import { defineApp } from "@nabom/kernel";

/**
 * The app: the plugins the setup chose, one value. A plugin in the setup and not here (or here and not in the setup)
 * does not compile. `T1` is the profile of a deployed app: it takes no in-memory adapter.
 */
export const nabom = defineApp({
  setup,
  plugins: [
    account(),
    app(),
    data(),
    holiday(),
    insight(),
    record(),
    routine(),
    schedule(),
    trial(),
    weather(),
  ],
  profile: "T1",
});
