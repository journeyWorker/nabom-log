/**
 * `node tools/perf/count-queries.ts`: how many D1 calls (statements and batches) each kind of request makes. The D1
 * binding of the in-process app is wrapped in a counter; every call across to D1 costs the Worker CPU of its own
 * (serialising the statement, reading the answer), so the count is a cost of the request.
 */
import { webHandler } from "../../apps/api/src/app-layer.ts";
import { startD1 } from "../test-support/d1.ts";
import { fixedClock, signInAs, testBindings } from "../test-support/api.ts";

const d1 = await startD1("count-queries");
let statements = 0;
let batches = 0;
/** A prepared statement whose execution is counted: one call across to D1. A batch is one call, whatever it holds. */
const countStatement = (statement: D1PreparedStatement): D1PreparedStatement =>
  new Proxy(statement, {
    get(target, name) {
      const value = Reflect.get(target, name);
      if (name === "bind")
        return (...values: Array<unknown>) => countStatement(target.bind(...values));
      if (name === "all" || name === "run" || name === "first" || name === "raw")
        return (...args: Array<never>) => {
          statements += 1;
          return value.apply(target, args);
        };
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
const counted = new Proxy(d1.db, {
  get(target, name) {
    const value = Reflect.get(target, name);
    if (name === "prepare") return (sql: string) => countStatement(target.prepare(sql));
    if (name === "batch")
      return (list: Array<D1PreparedStatement>) => {
        batches += 1;
        return target.batch(list);
      };
    return typeof value === "function" ? value.bind(target) : value;
  },
});
const web = webHandler(testBindings(counted, d1.media), { clock: fixedClock });
const boss = await signInAs(d1.db, { id: "usr_boss", email: "boss@example.com" });
const uuid7 = () => {
  const time = Date.UTC(2026, 10, 25, 3, 0, 0).toString(16).padStart(12, "0");
  const random = crypto.randomUUID().replaceAll("-", "");
  return `${time.slice(0, 8)}-${time.slice(8)}-7${random.slice(0, 3)}-8${random.slice(3, 6)}-${random.slice(6, 18)}`;
};
const ask = async (
  label: string,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = { cookie: boss },
) => {
  statements = 0;
  batches = 0;
  const response = await web.handler(
    new Request(`http://x${path}`, {
      method,
      headers: {
        ...headers,
        ...(body === undefined
          ? {}
          : {
              "content-type": "application/json",
              ...(method === "POST" ? { "idempotency-key": uuid7() } : {}),
            }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  await response.text();
  console.log(
    `${label.padEnd(34)} ${String(response.status)}  single statements ${statements}  batches ${batches}`,
  );
};
await ask("GET /v1/status (no login)", "GET", "/v1/status", undefined, {});
await ask("GET /v1/whoami", "GET", "/v1/whoami");
await ask("GET /v1/whoami again", "GET", "/v1/whoami");
await ask("QUERY /v1/plan-items", "QUERY", "/v1/plan-items", { where: {} });
await ask("POST /v1/plan-items (write)", "POST", "/v1/plan-items", {
  id: `itm_${uuid7()}`,
  title: "t",
  placement: { kind: "date", on: "2026-11-25" },
});
await ask("POST /v1/plan-items (write) 2", "POST", "/v1/plan-items", {
  id: `itm_${uuid7()}`,
  title: "t",
  placement: { kind: "date", on: "2026-11-25" },
});
// the screens of the growth tab: a month with the numbers of its routines and emotions, and the month of its moments
await ask("QUERY /v1/insights month + routines, moods", "QUERY", "/v1/insights?limit=1", {
  where: { month: "2026-11", asOf: "2026-11-25" },
  include: ["routines", "moods"],
});
await ask("QUERY /v1/insights moments (hasMoments)", "QUERY", "/v1/insights?limit=1", {
  where: { hasMoments: true, asOf: "2026-11-25", month: { $lte: "2026-11" } },
  sort: [{ field: "month", dir: "desc" }],
  include: ["moments"],
});
await web.dispose();
await d1.dispose();
process.exit(0);
