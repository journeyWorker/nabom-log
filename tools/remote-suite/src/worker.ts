/**
 * A throwaway Worker that runs the `app.commit` cases (`packages/adapters/test/sql-d1/cases.ts`, the module the local
 * suite runs) on the real D1 it is bound to. `POST /run` runs every case and answers with one report per case,
 * `POST /run?case=app.commit.04` one of them; `POST /commit-once` makes one `commit` (a new owner and key, one event
 * and one projection row) so the CPU time of a write can be read from the invocation logs. Each route needs the bearer
 * secret `SUITE_TOKEN`. It is deployed for the measurement and deleted after it
 * (docs/architecture/measurements/increment-0.md): it is not part of the product.
 */
import { Effect, Result } from "effect";
import { SqlD1 } from "../../../packages/adapters/src/index.ts";
import { cases, commitOnce, runCase } from "../../../packages/adapters/test/sql-d1/cases.ts";

interface Env {
  readonly DB: D1Database;
  readonly SUITE_TOKEN: string;
}

const encoder = new TextEncoder();

/** The two secrets are hashed first, so the comparison has equal lengths and takes the same time for every guess. */
const authorized = async (given: string, secret: string): Promise<boolean> => {
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(given)),
    crypto.subtle.digest("SHA-256", encoder.encode(secret)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "POST" || (url.pathname !== "/run" && url.pathname !== "/commit-once"))
      return json({ error: "not found" }, 404);
    if (typeof env.SUITE_TOKEN !== "string" || env.SUITE_TOKEN === "")
      return json({ error: "no secret is set" }, 500);
    const bearer = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!(await authorized(bearer, env.SUITE_TOKEN))) return json({ error: "unauthorized" }, 401);
    if (url.pathname === "/commit-once") {
      const done = await commitOnce.pipe(
        Effect.result,
        Effect.provide(SqlD1(env.DB)),
        Effect.runPromise,
      );
      return Result.isSuccess(done)
        ? json(done.success)
        : json({ error: String(done.failure) }, 500);
    }
    const wanted = url.searchParams.get("case");
    const chosen = wanted === null ? cases : cases.filter((item) => item.name.startsWith(wanted));
    if (chosen.length === 0) return json({ error: `no case ${wanted}` }, 404);
    const reports = await Effect.forEach(chosen, runCase).pipe(
      Effect.provide(SqlD1(env.DB)),
      Effect.runPromise,
    );
    return json({ colo: request.cf?.colo ?? null, reports });
  },
};
