/** Starts the mock server in the browser. Imported only when the dev server runs; the build never reaches it. */
import { setupWorker } from "msw/browser";
import { todayOf } from "../src/shared/lib/dates.ts";
import { handlers } from "./handlers.ts";
import { applyScenarioFromAddress, currentScenario } from "./scenario.ts";
import { getState, resetState, save } from "./store.ts";

export const startMocks = async (): Promise<void> => {
  const today = todayOf();
  if (applyScenarioFromAddress()) {
    const scenario = currentScenario();
    const state = resetState(today, scenario === "empty");
    if (scenario === "signed-out") state.session = "none";
    if (scenario === "operator") state.session = "operator";
    save();
  } else getState(today);
  await setupWorker(...handlers).start({ quiet: true });
};
