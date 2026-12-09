/**
 * `bun run dev:seed-qa --run <id> [--url <dev Worker>] [--only ttottungi,journey,empty]`.
 * Reserves a new dev QA run, registers the selected personas and seeds through the application's usual writes.
 * Each write names the time it happened (`x-qa-now`) and an idempotency key made then.
 *
 * Dev only: it refuses the production host and any build that is not "dev" (the tests run it against the app in process, whose build is "test"). It prints what it did, never a cookie.
 */
import { parseArgs } from "node:util";
import { journey } from "./journey.ts";
import { Life, type Step, uuid7 } from "./script.ts";
import { ttottungi } from "./ttottungi.ts";

const DEV_WORKER = "https://nabom-log-dev.itmnext13.workers.dev";

const PERSONAS: Readonly<Record<string, (life: Life) => void>> = {
  ttottungi,
  journey,
  empty: () => undefined,
};

// failure-policy: report CLI argument typos before the tool contacts a server
const options = (() => {
  try {
    return parseArgs({
      options: {
        run: { type: "string" },
        url: { type: "string" },
        now: { type: "string" },
        only: { type: "string" },
      },
    }).values;
  } catch (error) {
    console.error(String(error));
    process.exit(2);
  }
})();
const inputRun = options.run;
if (inputRun === undefined || !/^[A-Za-z0-9-]{1,32}$/u.test(inputRun)) {
  console.error("dev:seed-qa requires --run <id>: 1–32 ASCII letters, digits or hyphens");
  process.exit(2);
}
const base = (options.url ?? DEV_WORKER).replace(/\/$/, "");
if (new URL(base).hostname.endsWith("chorok.day")) {
  console.error(
    `dev:seed-qa refuses ${base}: it makes people and writes their days; it is for the dev Worker only`,
  );
  process.exit(2);
}
const moment = options.now === undefined ? Date.now() : Date.parse(options.now);
if (Number.isNaN(moment)) {
  console.error("dev:seed-qa: --now is a moment like 2026-11-30T00:30:00+09:00");
  process.exit(2);
}
const only = (options.only ?? Object.keys(PERSONAS).join(","))
  .split(",")
  .map((name) => name.trim());
const unknown = only.filter((name) => !Object.hasOwn(PERSONAS, name));
if (unknown.length > 0) {
  console.error(
    `dev:seed-qa: no such account: ${unknown.join(", ")} (one of ${Object.keys(PERSONAS).join(", ")})`,
  );
  process.exit(2);
}
if (new Set(only).size !== only.length) {
  console.error("dev:seed-qa: --only must not repeat a persona");
  process.exit(2);
}

const status = await fetch(`${base}/v1/status`).then((response) => response.json());
const build =
  typeof status === "object" && status !== null
    ? Reflect.get(Reflect.get(status, "data") ?? {}, "build")
    : undefined;
if (build !== "dev" && build !== "test") {
  console.error(
    `dev:seed-qa refuses ${base}: /v1/status says build "${String(build)}", not "dev" (or the in-process "test" of the tests)`,
  );
  process.exit(2);
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** What a request carries from the cookies a sign-in set. */
const cookieOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");

const responseFailure = async (response: Response): Promise<string> => {
  // failure-policy: non-JSON error responses still report their HTTP status.
  const body = await response
    .json<{ error?: string | { code?: unknown; message?: unknown } }>()
    .catch(() => undefined);
  const error = body?.error;
  const code = typeof error === "string" ? error : error?.code;
  const status =
    typeof code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/u.test(code)
      ? `${response.status} (${code})`
      : String(response.status);
  const message =
    typeof error === "object" && typeof error?.message === "string"
      ? error.message
          .replace(/[\p{Cc}\s]+/gu, " ")
          .trim()
          .slice(0, 160)
      : "";
  return message === "" ? status : `${status}: ${message}`;
};

const send = async (cookie: string, step: Step): Promise<void> => {
  const response = await fetch(`${base}${step.path}`, {
    method: step.method,
    headers: {
      cookie,
      "content-type": "application/json",
      "idempotency-key": uuid7(step.at),
      "x-qa-now": String(step.at),
    },
    body: JSON.stringify(step.body),
  });
  if (!response.ok)
    throw new Error(
      `${step.label}: ${step.method} ${step.path} answered ${await responseFailure(response)}`,
    );
};

const reserved = await post("/api/qa/runs", { runId: inputRun, personas: only });
if (!reserved.ok) {
  console.error(`dev:seed-qa: cannot reserve ${inputRun}: ${await responseFailure(reserved)}`);
  process.exit(1);
}
const { runId } = await reserved.json<{ runId: string }>();
console.log(`run: ${runId}`);

const seed = async (name: string): Promise<boolean> => {
  const path = `/api/qa/runs/${runId}/personas/${name}`;
  let email: string | undefined;
  try {
    const joined = await post(path, {});
    if (!joined.ok) throw new Error(`registration answered ${await responseFailure(joined)}`);
    ({ email } = await joined.json<{ email: string }>());
    const cookie = cookieOf(joined);
    const life = new Life(moment);
    PERSONAS[name]?.(life);
    const { steps } = life.script();
    // failure-policy: on a refused operation report an unsuccessful seed to the same run before returning the error.
    try {
      for (const step of steps) await send(cookie, step);
    } catch (error) {
      const failed = await post(path, { ready: false }, { cookie }, "PATCH");
      if (!failed.ok)
        console.error(
          `${name}: recording the seed result answered ${await responseFailure(failed)}`,
        );
      throw error;
    }
    const ready = await post(path, { ready: true }, { cookie }, "PATCH");
    if (!ready.ok)
      throw new Error(`recording the seed result answered ${await responseFailure(ready)}`);
    console.log(`${name}: ${email} 준비됨 (${steps.length})`);
    return true;
  } catch (error) {
    console.log(`${name}: ${email === undefined ? "" : `${email} `}실패`);
    console.error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
};

const results = await Promise.all(only.map(seed));
process.exit(results.every(Boolean) ? 0 : 1);
