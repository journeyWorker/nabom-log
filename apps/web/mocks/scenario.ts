import type { FailureParts } from "@nabom/contract";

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

/** What a scenario does to a request for a file or for the notices, which are not the contract's JSON routes. */
export interface Trouble {
  /** The connection is down: the request ends as the browser ends one with no network. */
  readonly offline?: true;
  readonly slow?: true;
  /** Why a file is not given, and why one is not taken. */
  readonly refusesRead?: FailureParts;
  readonly refusesWrite?: FailureParts;
  /** The notices file is not there, with this status. */
  readonly noticesStatus?: number;
}

const WITHDRAWN: FailureParts = { code: "MEMBER_DENIED", message: "the invite was withdrawn" };

export const TROUBLES: Readonly<Record<Scenario, Trouble>> = {
  default: {},
  empty: {},
  error: { noticesStatus: 503 },
  slow: { slow: true },
  "signed-out": {},
  denied: {},
  revoked: { refusesRead: WITHDRAWN, refusesWrite: WITHDRAWN },
  operator: {},
  reject: {},
  expired: {},
  limit: {},
  "tracker-unset": {},
  "github-down": {},
  "github-denied": {},
  offline: { offline: true },
  "export-failed": {},
  "import-other-account": {},
  "import-failed": {},
  "import-busy": {},
  unsupported: {
    refusesWrite: { code: "CLIENT_UNSUPPORTED", message: "this app is out of date" },
  },
};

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
