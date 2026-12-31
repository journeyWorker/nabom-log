/** What the scenario and the session do to a request for a file (a photo, a bundle) before its route sees it. */
import { delay, HttpResponse } from "msw";
import { todayOf } from "../src/shared/lib/dates.ts";
import { failure } from "./envelope.ts";
import { currentScenario, TROUBLES } from "./scenario.ts";
import { getState } from "./store.ts";

export const fileGate = async (isWrite: boolean): Promise<Response | undefined> => {
  const trouble = TROUBLES[currentScenario()];
  /* the connection is down: a file's request ends as every request does with no network (`serve` in `handlers.ts`) */
  if (trouble.offline) return HttpResponse.error();
  if (trouble.slow) await delay(1500);
  if (getState(todayOf()).session === "none")
    return failure({ code: "AUTH_REQUIRED", message: "sign in first" });
  const refusal = isWrite ? trouble.refusesWrite : trouble.refusesRead;
  return refusal === undefined ? undefined : failure(refusal);
};
