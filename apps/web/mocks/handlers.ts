/**
 * The mock server: the place that pretends to be the server. Its routes are the contract's (`contractOperations`: the
 * method and path of every operation of the `schedule` and `account` plugins); a request is read as the edge reads it
 * (a body, `limit` and `cursor` of the URL, the path's parameters, the input's Schema with no excess property, the
 * `Idempotency-Key` of a write) and the answer is encoded by the operation's output Schema. What an operation does is
 * `operations.ts`.
 */
import {
  AccountSpec,
  AppSpec,
  contractOperations,
  DataSpec,
  failureParts,
  HolidaySpec,
  InsightSpec,
  isKnownFailure,
  RecordSpec,
  RoutineSpec,
  ScheduleSpec,
  WeatherSpec,
} from "@nabom/contract";
import { Result, Schema } from "effect";
import { http, HttpResponse, delay, type HttpHandler } from "msw";
import { todayOf } from "../src/shared/lib/dates.ts";
import { dataFileHandlers } from "./data/index.ts";
import { failure, inputInvalid, ok } from "./envelope.ts";
import { noticesHandler } from "./notices.ts";
import { implementations } from "./operations.ts";
import { photoHandlers } from "./record/index.ts";
import { currentScenario } from "./scenario.ts";
import { Failed } from "./schedule.ts";
import { getState, save, type MockState } from "./store.ts";

/** One route the mock serves, with how its input is decoded and its answer encoded. */
interface Route {
  readonly name: string;
  readonly method: string;
  readonly path: string;
  readonly write: boolean;
  /** A person's (not `anyone`'s): its answer says the head of their journal, a read's where it was when it was made. */
  readonly personal: boolean;
  readonly decode: (input: unknown) => Result.Result<unknown, { readonly message: string }>;
  readonly encode: (data: unknown) => Result.Result<unknown, { readonly message: string }>;
}

const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown));

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const contractRoutes: ReadonlyArray<Route> = contractOperations([
  ScheduleSpec,
  AccountSpec,
  RoutineSpec,
  RecordSpec,
  InsightSpec,
  DataSpec,
  HolidaySpec,
  AppSpec,
  WeatherSpec,
])
  .filter((operation) => operation.spec.surfaces.includes("http"))
  .flatMap((operation) =>
    operation.routes.map((route): Route => ({
      name: operation.name,
      method: route.method,
      path: route.path,
      write: operation.spec.effect !== "read",
      personal: !operation.spec.audience.includes("anyone"),
      decode: (input) =>
        Schema.decodeUnknownResult(operation.spec.input)(input, { onExcessProperty: "error" }),
      encode: Schema.encodeUnknownResult(operation.spec.output),
    })),
  );

/** What the scenario does to a request before the route sees it. */
const scenarioGate = async (
  request: Request,
  isWrite: boolean,
  state: MockState,
): Promise<Response | undefined> => {
  const scenario = currentScenario();
  if (scenario === "slow") await delay(1500);
  if (state.session === "none") return failure({ code: "AUTH_REQUIRED", message: "sign in first" });
  if (scenario === "revoked")
    return failure({ code: "MEMBER_DENIED", message: "the invite was withdrawn" });
  if (scenario === "error" && !isWrite && !new URL(request.url).pathname.endsWith("/whoami"))
    return failure({ code: "STORE_UNAVAILABLE", message: "the store is not available" });
  if (scenario === "unsupported" && isWrite)
    return failure({ code: "CLIENT_UNSUPPORTED", message: "this app is out of date" });
  return undefined;
};

/** The JSON body of a request; none is `{}`. */
const readBody = async (request: Request): Promise<Record<string, unknown>> => {
  const text = await request.text();
  if (text.trim() === "") return {};
  const parsed = decodeJson(text);
  if (Result.isFailure(parsed))
    throw new Failed({ code: "INPUT_INVALID", message: "the body is not JSON" });
  const body = parsed.success;
  if (typeof body === "object" && body !== null && !Array.isArray(body))
    return Object.fromEntries(Object.entries(body));
  throw new Failed({ code: "INPUT_INVALID", message: "the body is a JSON object" });
};

/** `limit` and `cursor` are URL parameters, never body members; a `limit` that is not digits stays text. */
const pagingOf = (url: URL): Record<string, unknown> => {
  const limit = url.searchParams.get("limit");
  const cursor = url.searchParams.get("cursor");
  return {
    ...(limit === null ? {} : { limit: /^\d+$/.test(limit) ? Number(limit) : limit }),
    ...(cursor === null ? {} : { cursor }),
  };
};

/** The key of a write: a UUIDv7 in its lowercase 36-character form. */
const keyOf = (request: Request): string => {
  const key = request.headers.get("Idempotency-Key");
  if (key === null)
    throw new Failed({
      code: "INPUT_INVALID",
      message: "a write carries an Idempotency-Key",
      field: "Idempotency-Key",
    });
  if (!UUID_V7.test(key))
    throw new Failed({
      code: "INPUT_INVALID",
      message: "the Idempotency-Key is not a UUIDv7 in its lowercase 36-character form",
      field: "Idempotency-Key",
    });
  return key;
};

const serve =
  (route: Route) =>
  async (context: {
    request: Request;
    params: Record<string, unknown>;
  }): Promise<Response | undefined> => {
    const { request, params } = context;
    if (request.method !== route.method) return undefined;
    /* the connection is down: the request ends as the browser ends one with no network (a TypeError), whatever the route */
    if (currentScenario() === "offline") return HttpResponse.error();
    const state = getState(todayOf());
    const gate = await scenarioGate(request, route.write, state);
    if (gate !== undefined) return gate;
    try {
      const query = route.method === "QUERY";
      const body = route.method === "GET" ? {} : await readBody(request);
      if (query && ("limit" in body || "cursor" in body))
        return inputInvalid(
          "limit and cursor are URL parameters, not body members",
          "limit" in body ? "/limit" : "/cursor",
        );
      const raw = {
        ...body,
        ...pagingOf(new URL(request.url)),
        // the router also names the `*` of the pattern (`0`): only the path's own parameters are input
        ...Object.fromEntries(
          [...route.path.matchAll(/\{(\w+)\}/g)].map(([, name = ""]) => [
            name,
            String(params[name]),
          ]),
        ),
      };
      const decoded = route.decode(raw);
      if (Result.isFailure(decoded))
        return failure({ code: "INPUT_INVALID", message: decoded.failure.message });
      const key = route.write ? keyOf(request) : undefined;
      const input = JSON.stringify(decoded.success);
      const prior = key === undefined ? undefined : state.applied[key];
      if (prior !== undefined)
        return prior.operation === route.name && prior.input === input
          ? ok(prior.data, { head: state.head, scopes: prior.scopes })
          : failure({ code: "OPERATION_REUSED", message: "the key was used for another command" });
      if (route.write && currentScenario() === "expired")
        return failure({
          code: "OPERATION_EXPIRED",
          message: "the key is older than its record is kept",
        });
      if (route.write && currentScenario() === "reject")
        return failure({
          code: "PLAN_ITEM_CONFLICT",
          message: "the server did not accept the change",
        });
      const outcome = implementations[route.name]?.(state, decoded.success);
      if (outcome === undefined) throw new Error(`the mock has no operation ${route.name}`);
      const encoded = route.encode(outcome.data);
      if (Result.isFailure(encoded)) {
        console.error(
          `the mock's answer of ${route.name} is not the contract's: ${encoded.failure.message}`,
        );
        return failure({
          code: "INTERNAL",
          message: "the service failed; the cause is in its logs",
        });
      }
      if (key !== undefined) {
        // the value of a new token is answered once: a replay record would keep it in the mock's `localStorage`
        if (route.name !== "tokens.create")
          state.applied[key] = {
            operation: route.name,
            input,
            data: encoded.success,
            scopes: outcome.scopes ?? [],
          };
        save();
      }
      return ok(
        encoded.success,
        route.write
          ? { head: state.head, scopes: outcome.scopes ?? [] }
          : route.personal
            ? { head: state.head }
            : undefined,
      );
    } catch (error) {
      if (error instanceof Failed) return failure(error.parts);
      if (isKnownFailure(error)) return failure(failureParts(error));
      throw error;
    }
  };

/** `/v1/plan-items/{id}` is `/v1/plan-items/:id` to the router. */
const patternOf = (path: string): string => `*${path.replaceAll(/\{(\w+)\}/g, ":$1")}`;

export const handlers: ReadonlyArray<HttpHandler> = [
  // `http.all`: the router has no `QUERY`; `serve` lets a request of another method fall through to the next route
  ...contractRoutes.map((route) => http.all(patternOf(route.path), serve(route))),

  ...photoHandlers,
  ...dataFileHandlers,
  noticesHandler,

  http.post("*/api/auth/sign-in/social", async ({ request }) => {
    if (currentScenario() === "offline") return HttpResponse.error();
    const asked: unknown = await request.json();
    const callback =
      typeof asked === "object" && asked !== null && "callbackURL" in asked
        ? new URL(String(asked.callbackURL))
        : undefined;
    const state = getState(todayOf());
    const scenario = currentScenario();
    state.session = scenario === "operator" ? "operator" : "user";
    save();
    // as the real server: Google returns to the page asked for (`callbackURL`), the refused account to `errorCallbackURL`
    const url =
      scenario === "denied"
        ? "/login/denied"
        : `${callback?.pathname ?? "/"}${callback?.search ?? ""}${callback?.hash ?? ""}`;
    return HttpResponse.json({ url, redirect: true });
  }),
  http.post("*/api/auth/sign-out", () => {
    if (currentScenario() === "offline") return HttpResponse.error();
    const state = getState(todayOf());
    state.session = "none";
    save();
    return HttpResponse.json({ success: true });
  }),
];
