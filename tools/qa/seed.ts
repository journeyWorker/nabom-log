/**
 * `bun run dev:seed-qa [--url <dev Worker>] [--only ttottungi,journey,empty]`: gives each test account of the dev Worker a
 * new start and the days it lives through (docs/agents/qa.md). Each account is reset (`/api/qa/reset`), signed in
 * (`/api/qa/login`: better-auth's own email sign-in) and then written to with the app's own operations, each sent with
 * the moment it happened (`x-qa-now`) and a key made then. Nothing is written but through the API.
 *
 * Dev only: it refuses the production host and any build that is not "dev" (the tests run it against the app in process, whose build is "test"). It prints what it did, never a cookie.
 */
import { journey } from "./journey.ts";
import { Life, type Step, uuid7 } from "./script.ts";
import { ttottungi } from "./ttottungi.ts";

const DEV_WORKER = "https://nabom-log-dev.itmnext13.workers.dev";

const PERSONAS: Readonly<Record<string, (life: Life) => void>> = {
  ttottungi,
  journey,
  empty: () => undefined,
};

const option = (name: string): string | undefined => {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
};

const base = (option("url") ?? DEV_WORKER).replace(/\/$/, "");
if (new URL(base).hostname.endsWith("chorok.day")) {
  console.error(
    `dev:seed-qa refuses ${base}: it makes people and writes their days; it is for the dev Worker only`,
  );
  process.exit(2);
}
const moment = option("now") === undefined ? Date.now() : Date.parse(option("now") ?? "");
if (Number.isNaN(moment)) {
  console.error("dev:seed-qa: --now is a moment like 2026-11-30T00:30:00+09:00");
  process.exit(2);
}
const only = (option("only") ?? Object.keys(PERSONAS).join(","))
  .split(",")
  .map((name) => name.trim())
  .filter((name) => name !== "");
const unknown = only.filter((name) => PERSONAS[name] === undefined);
if (unknown.length > 0) {
  console.error(
    `dev:seed-qa: no such account: ${unknown.join(", ")} (one of ${Object.keys(PERSONAS).join(", ")})`,
  );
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

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

/** What a request carries from the cookies a sign-in set. */
const cookieOf = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");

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
      `${step.label}: ${step.method} ${step.path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
};

const seed = async (name: string): Promise<number> => {
  const reset = await post("/api/qa/reset", { persona: name });
  if (!reset.ok) throw new Error(`${name}: reset answered ${reset.status}`);
  const login = await post("/api/qa/login", { persona: name });
  if (!login.ok) throw new Error(`${name}: login answered ${login.status}`);
  const cookie = cookieOf(login);
  const life = new Life(moment);
  PERSONAS[name]?.(life);
  const { steps } = life.script();
  let done = 0;
  for (const step of steps) {
    await send(cookie, step);
    done += 1;
    if (done % 25 === 0) console.log(`${name}: ${done} of ${steps.length}`);
  }
  return steps.length;
};

const started = Date.now();
const results = await Promise.allSettled(only.map((name) => seed(name)));
results.forEach((result, index) => {
  const name = only[index] ?? "?";
  if (result.status === "fulfilled") console.log(`${name}: ${result.value} operations`);
  else
    console.error(
      `${name}: FAILED ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`,
    );
});
console.log(`done in ${Math.round((Date.now() - started) / 1000)} s on ${base}`);
process.exit(results.some((result) => result.status === "rejected") ? 1 : 0);
