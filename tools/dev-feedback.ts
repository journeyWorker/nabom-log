/**
 * `bun tools/dev-feedback.ts <url> <cookie-file>`: a report through the DEV Worker to a real GitHub issue and back: the
 * report is sent (twice, to see that it is one), the durable runner files it, the list says `delivered`, the issue is
 * closed with `gh` and the list says `done`. The cookie file is made by `tools/dev-session.ts`. Every text it sends begins
 * with `[test]` and the issue it makes is closed at the end. It prints what it saw and how long each step took, never a
 * secret. Dev only: it refuses production and any build that is not "dev".
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Schema } from "effect";

const [base, cookieFile] = process.argv.slice(2);
if (base === undefined || cookieFile === undefined) {
  console.error("usage: bun tools/dev-feedback.ts <url> <cookie-file>");
  process.exit(2);
}
if (new URL(base).hostname.endsWith("chorok.day")) {
  console.error(
    `dev-feedback refuses ${base}: it makes a GitHub issue; it is for the dev Worker, never production`,
  );
  process.exit(2);
}
const built = await (await fetch(`${base}/v1/status`)).json();
const build =
  typeof built === "object" && built !== null
    ? Reflect.get(Reflect.get(built, "data") ?? {}, "build")
    : undefined;
if (build !== "dev") {
  console.error(
    `dev-feedback refuses ${base}: /v1/status says build "${String(build)}", not "dev"`,
  );
  process.exit(2);
}
const cookie = readFileSync(cookieFile, "utf8").trim();
const REPO = "journeyWorker/nabom-log-private";

const uuid7 = (): string => {
  const time = Date.now().toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};

/** What this reads of an answer: a report, the list of them, or the code of a failure. */
const Body = Schema.Struct({
  data: Schema.optionalKey(
    Schema.Struct({
      id: Schema.optionalKey(Schema.String),
      state: Schema.optionalKey(Schema.String),
      items: Schema.optionalKey(
        Schema.Array(Schema.Struct({ id: Schema.String, state: Schema.String })),
      ),
    }),
  ),
  error: Schema.optionalKey(Schema.Struct({ code: Schema.String })),
});
const decodeBody = Schema.decodeUnknownSync(Body);

interface Answer {
  readonly status: number;
  readonly ms: number;
  readonly body: typeof Body.Type;
  readonly retryAfter: string | null;
}

const call = async (
  method: string,
  path: string,
  body?: unknown,
  key?: string,
  withCookie = true,
): Promise<Answer> => {
  const started = performance.now();
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(withCookie ? { cookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(key === undefined ? {} : { "idempotency-key": key }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const ms = Math.round(performance.now() - started);
  return {
    status: response.status,
    ms,
    body: decodeBody(await response.json()),
    retryAfter: response.headers.get("retry-after"),
  };
};

const gh = (...args: ReadonlyArray<string>): string => {
  const ran = spawnSync("gh", [...args], { encoding: "utf8" });
  if (ran.status !== 0)
    throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${ran.stderr.trim()}`);
  return ran.stdout;
};

const decodeIssues = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Array(
      Schema.Struct({
        number: Schema.Int,
        title: Schema.String,
        body: Schema.String,
        state: Schema.String,
        labels: Schema.Array(Schema.Struct({ name: Schema.String })),
      }),
    ),
  ),
);

const context = {
  screen: "/day/$date",
  app: { build: "dev", contract: 1 },
  device: {
    os: "android",
    osVersion: "14",
    installed: true,
    persisted: true,
    screen: { width: 412, height: 915 },
    language: "ko-KR",
    timeZone: "Asia/Seoul",
  },
  unsent: 0,
  failures: [],
};

const say = (what: string, detail: unknown): void =>
  console.log(`${what}: ${JSON.stringify(detail)}`);

const id = `fbk_${uuid7()}`;
const input = {
  id,
  kind: "idea",
  text: `[test] 제보 실측 ${new Date().toISOString()}\n이 이슈는 dev 실측이 만들고 바로 닫습니다.`,
  context,
};
const key = uuid7();

say("without a login", (await call("POST", "/v1/feedback-reports", input, key, false)).status);
const empty = await call(
  "POST",
  "/v1/feedback-reports",
  { ...input, id: `fbk_${uuid7()}`, text: "  " },
  uuid7(),
);
say("empty text", { status: empty.status, code: empty.body.error?.code });

const first = await call("POST", "/v1/feedback-reports", input, key);
say("send", { status: first.status, ms: first.ms, state: first.body.data?.state });
const again = await call("POST", "/v1/feedback-reports", input, key);
const otherKey = await call("POST", "/v1/feedback-reports", input, uuid7());
say("send again (same key, other key)", [
  again.status,
  otherKey.status,
  again.body.data?.id === id,
  otherKey.body.data?.id === id,
]);

const sentAt = performance.now();
let delivered: Answer | undefined;
for (let n = 0; n < 45; n += 1) {
  const list = await call("GET", "/v1/feedback-reports");
  const mine = list.body.data?.items?.find((item) => item.id === id);
  if (mine?.state === "delivered") {
    delivered = list;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
say(
  "delivered after (ms)",
  delivered === undefined
    ? "NOT delivered in 90 s"
    : { ms: Math.round(performance.now() - sentAt), listMs: delivered.ms },
);
if (delivered === undefined) process.exit(1);

// GitHub's list lags a moment behind a new issue: ask again for a few seconds
const issuesOf = () =>
  decodeIssues(
    gh(
      "issue",
      "list",
      "-R",
      REPO,
      "--label",
      "from-app",
      "--state",
      "all",
      "--limit",
      "100",
      "--json",
      "number,title,body,state,labels",
    ),
  ).filter((issue) => issue.body.includes(id));
let found = issuesOf();
for (let n = 0; n < 5 && found.length === 0; n += 1) {
  await new Promise((resolve) => setTimeout(resolve, 2000));
  found = issuesOf();
}
say("issues with this report's marker", found.length);
const issue = found[0];
if (issue === undefined) process.exit(1);
console.log(
  `issue #${issue.number} ${issue.state}\ntitle: ${issue.title}\nlabels: ${issue.labels.map((label) => label.name).join(", ")}\n--- body\n${issue.body}\n---`,
);

gh(
  "issue",
  "close",
  String(issue.number),
  "-R",
  REPO,
  "--comment",
  "dev measurement: closed by tools/dev-feedback.ts",
);
let done: Answer | undefined;
for (let n = 0; n < 5; n += 1) {
  const list = await call("GET", "/v1/feedback-reports");
  if (list.body.data?.items?.find((item) => item.id === id)?.state === "done") {
    done = list;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
say("closed issue reads as done", done === undefined ? "NOT done" : { listMs: done.ms });
if (done === undefined) process.exit(1);
