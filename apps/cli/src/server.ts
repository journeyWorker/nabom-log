/**
 * The server nabom calls when `NABOM_URL` is not set: the dev Worker. A placeholder until the Worker is deployed
 * (`.invalid` never resolves).
 */
export const DEFAULT_SERVER = "https://nabom-log-dev.itmnext13.workers.dev";

/** The server of an invocation: `NABOM_URL`, else {@link DEFAULT_SERVER}. */
export const serverOf = (env: Readonly<Record<string, string | undefined>>): string => {
  const given = env["NABOM_URL"];
  return given === undefined || given === "" ? DEFAULT_SERVER : given;
};
