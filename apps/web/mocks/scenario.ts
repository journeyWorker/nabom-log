/**
 * A scenario decides what the mock server does, so every state of a screen can be opened on purpose:
 * `?mock=<name>` in the address sets it (it stays until `?mock=default`).
 */
export type Scenario =
  | "default"
  | "empty"
  | "error"
  | "slow"
  | "signed-out"
  | "denied"
  | "revoked"
  | "operator"
  | "reject"
  | "expired"
  | "limit"
  | "tracker-unset"
  | "github-down"
  | "github-denied"
  | "offline"
  | "export-failed"
  | "import-other-account"
  | "import-failed"
  | "import-busy"
  | "unsupported";

const NAMES: ReadonlyArray<Scenario> = [
  "default",
  "empty",
  "error",
  "slow",
  "signed-out",
  "denied",
  "revoked",
  "operator",
  "reject",
  "expired",
  "limit",
  "tracker-unset",
  "github-down",
  "github-denied",
  "offline",
  "export-failed",
  "import-other-account",
  "import-failed",
  "import-busy",
  "unsupported",
];
const KEY = "nabom.mock.scenario";

export const currentScenario = (): Scenario => {
  const stored = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
  return NAMES.find((name) => name === stored) ?? "default";
};

/** Reads `?mock=<name>` from the address and keeps it; true when it names a scenario other than the one kept. */
export const applyScenarioFromAddress = (): boolean => {
  if (typeof location === "undefined") return false;
  const wanted = new URLSearchParams(location.search).get("mock");
  const next = NAMES.find((name) => name === wanted);
  if (next === undefined) return false;
  const changed = currentScenario() !== next;
  localStorage.setItem(KEY, next);
  return changed || wanted !== null;
};
