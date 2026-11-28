import { defineProductSetup } from "./specs.ts";

/**
 * Which plugins this product turned on, and with which options: the one place it is chosen. The server, the web and
 * the CLI read it. `trial` is the skeleton's own plugin; it leaves the setup when the first real plugin lands.
 */
export const setup = defineProductSetup({
  account: {},
  app: {},
  data: {},
  holiday: {},
  insight: {},
  record: {},
  routine: {},
  schedule: {},
  trial: {},
  weather: {},
});
