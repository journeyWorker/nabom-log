import { Authenticator, admit, type JournalReader } from "@nabom/application";
import {
  AuthRequired,
  failureOf,
  failureParts,
  isKnownFailure,
  isRecord,
  QueryInvalid,
  successOf,
} from "@nabom/contract";
import { type AppOperation, IdempotencyKey, InputInvalid, StoreFailed } from "@nabom/kernel";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { Cause, Effect, Result, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { PromiseBridge } from "../promise-bridge.ts";
import { checkClient, logFailure, respond } from "../respond.ts";
import { runOperation } from "../run.ts";
import { HTTP_STATUS } from "../status.ts";
import { isTextRequest, redactTexts } from "./redact.ts";
import { type Tool, toolsOf } from "./tools.ts";

/**
 * MCP over HTTP (no `sessionIdGenerator`, so stateless): the official SDK's `Server` behind `WebStandardStreamableHTTPServerTransport`, stateless (a server
 * and a transport for each request, no session) and answering JSON. The protocol (the `Accept` and
 * `MCP-Protocol-Version` headers, JSON-RPC) is the SDK's. What is ours is here: a token is the only way in, a tool is a
 * plugin and `{op, args}` names one of its operations (`tools/list` says so in JSON Schema), and the answer is the HTTP
 * document of that operation. Everything MCP is in this folder, so that a new revision of the protocol is a change of
 * one place.
 */
const SERVER_NAME = "nabom-log";
const INSTRUCTIONS =
  "The tools are the plugins of nabom-log: call one with {op, args}. Writes carry args.operation (a UUIDv7) and, when they have a day to act on, args.today; what cannot be undone carries args.confirm: true. The line, the diary and the memo of a day come as lengths unless args.include asks for them.";

const decodeKey = Schema.decodeUnknownResult(IdempotencyKey);

const isIncludeList = (value: unknown): value is ReadonlyArray<string> =>
  Array.isArray(value) && value.every((each) => typeof each === "string");

/** The call of one operation: the rules that are MCP's, then the operation as HTTP runs it. */
const callOperation = <R>(
  tool: Tool<R>,
  who: Parameters<typeof admit>[1],
  requestId: string,
  name: string,
  given: Readonly<Record<string, unknown>>,
) =>
  Effect.gen(function* () {
    const operation: AppOperation<R> | undefined = tool.operations.get(name);
    if (operation === undefined)
      return yield* new QueryInvalid({
        message: `the ${tool.name} tool has no operation ${name}`,
        field: "/op",
        expected: [...tool.operations.keys()],
      });
    // a read-only token is refused first, whatever the arguments are
    const principal = yield* admit(operation.spec, who);
    const { operation: operationKey, confirm, ...input } = given;
    if (operation.spec.effect === "destructive" && confirm !== true)
      return yield* new InputInvalid({
        message: `${name} cannot be undone: send confirm: true in args to do it`,
        field: "/confirm",
        hint: "show the person what will go, and send confirm: true when they agree",
      });
    let key: IdempotencyKey | undefined;
    if (operation.spec.key === "required") {
      const decoded = decodeKey(operationKey);
      if (Result.isFailure(decoded))
        return yield* new InputInvalid({
          message: `${name} is a write: args carry operation, a UUIDv7 made for it and sent again unchanged on a retry`,
          field: "/operation",
        });
      key = decoded.success;
    }
    // the texts of a day come back as lengths unless the call asks for them: `line`, `diary` and a day's `memo` in include are ours
    let asked: ReadonlySet<string> = new Set();
    let forwarded: Readonly<Record<string, unknown>> = input;
    if ("include" in input) {
      const { include, ...rest } = input;
      if (!isIncludeList(include))
        return yield* new QueryInvalid({
          message: "include is a list of names",
          field: "/include",
        });
      const ours = (each: string): boolean => isTextRequest(each, operation.collection);
      asked = new Set(include.filter(ours));
      const relations = include.filter((each) => !ours(each));
      forwarded =
        relations.length === 0 && operation.collection === "days"
          ? rest
          : { ...rest, include: relations };
    }
    const { data, acked } = yield* runOperation(
      operation,
      { principal, requestId, ...(key === undefined ? {} : { idempotencyKey: key }) },
      forwarded,
    );
    return { data: redactTexts(data, asked, operation.collection), acked };
  });

const failedBody = (failure: unknown) =>
  isKnownFailure(failure)
    ? failureParts(failure)
    : ({ code: "INTERNAL", message: "the service failed; the cause is in its logs" } as const);

/** The envelope as the text of a tool's answer. */
const encodeText = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** A tool as `tools/list` answers it: its arguments are `{op, args}`, `op` one of its operations. */
const listed = <R>(tool: Tool<R>) => ({
  name: tool.name,
  description: tool.description,
  inputSchema: {
    $schema: "http://json-schema.org/draft-07/schema#",
    type: "object" as const,
    properties: {
      op: { type: "string", enum: [...tool.operations.keys()] },
      args: { type: "object", propertyNames: { type: "string" }, additionalProperties: {} },
    },
    required: ["op"],
  },
  execution: { taskSupport: "forbidden" as const },
});

/** What a value of a JSON request is called where an argument is refused. */
const kindOfValue = (value: unknown): string => {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  // a JSON number past a double's range is read as ±Infinity
  if (typeof value === "number" && !Number.isFinite(value)) return String(value);
  return typeof value;
};

/** `{op, args}` of a call, or every argument that is not of its kind, a line each. Other members are not read. */
const argumentsOf = (given: Readonly<Record<string, unknown>>) => {
  const { op, args = {} } = given;
  if (typeof op === "string" && isRecord(args))
    // a member named `__proto__` is no argument of an operation
    return Result.succeed({
      op,
      args: Object.fromEntries(Object.entries(args).filter(([name]) => name !== "__proto__")),
    });
  return Result.fail(
    [
      ...(typeof op === "string"
        ? []
        : [`Invalid input: expected string, received ${kindOfValue(op)} at op`]),
      ...(isRecord(args)
        ? []
        : [`Invalid input: expected record, received ${kindOfValue(args)} at args`]),
    ].join("\n"),
  );
};

/** A call that did not succeed, as the answer of its tool. */
const errorResult = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true,
});

/** A call that names no tool, or arguments a tool does not take: told in the words of JSON-RPC's invalid params. */
const invalidParams = (message: string) => errorResult(`MCP error -32602: ${message}`);

export const mcpRoutes = <R>(operations: ReadonlyArray<AppOperation<R>>) => {
  const tools = toolsOf(operations);
  const handler = (request: HttpServerRequest.HttpServerRequest) =>
    Effect.gen(function* () {
      const requestId = `req_${yield* (yield* SecureRandom.SecureRandom).uuidV4()}`;
      const program = Effect.gen(function* () {
        const url = new URL(request.url, "http://worker.invalid");
        yield* checkClient(request);
        if (["token", "access_token", "api_key"].some((name) => url.searchParams.has(name)))
          return yield* new InputInvalid({
            message: "a token is sent in the Authorization header, never in the address",
            field: "token",
          });
        const needsToken = new AuthRequired({
          message:
            "MCP is reached with an access token in the Authorization header: make a token in the settings of the app, signed in with Google",
        });
        // a browser login is not a way in here, even when the cookie is good
        if (request.headers["authorization"] === undefined) return yield* needsToken;
        const who = yield* (yield* Authenticator).authenticate(new Headers(request.headers));
        if (who.token === undefined) return yield* needsToken;
        const services = yield* Effect.context<R | JournalReader>();
        const run = yield* PromiseBridge;
        // the status a refused call must have: who may not is HTTP's answer too, the SDK answers 200
        let refusal: number | undefined;
        const server = new Server(
          { name: SERVER_NAME, version: "1.0" },
          { capabilities: { tools: { listChanged: true } }, instructions: INSTRUCTIONS },
        );
        server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: tools.map(listed) }));
        server.setRequestHandler(CallToolRequestSchema, ({ params }) => {
          const tool = tools.find((each) => each.name === params.name);
          if (tool === undefined) return invalidParams(`Tool ${params.name} not found`);
          const given = argumentsOf(params.arguments ?? {});
          if (Result.isFailure(given))
            return invalidParams(
              `Input validation error: Invalid arguments for tool ${tool.name}: ${given.failure}`,
            );
          return run(
            services,
            callOperation(tool, who, requestId, given.success.op, given.success.args).pipe(
              Effect.flatMap(({ data, acked }) => encodeText(successOf(data, requestId, acked))),
              Effect.map((text) => ({ content: [{ type: "text" as const, text }] })),
              // failure-policy: a call that fails is an answer of the tool: a known failure by its code, a defect logged and told as INTERNAL
              Effect.catchCause((cause) => {
                const parts = failedBody(Cause.squash(cause));
                const status = HTTP_STATUS[parts.code];
                if (status === 401 || status === 403) refusal = status;
                return logFailure("an MCP call failed", cause).pipe(
                  Effect.andThen(encodeText(failureOf(parts, requestId))),
                  Effect.map(errorResult),
                  Effect.orDie,
                );
              }),
            ),
          );
        });
        const transport = new WebStandardStreamableHTTPServerTransport({
          enableJsonResponse: true,
        });
        const web = yield* HttpServerRequest.toWeb(request).pipe(
          Effect.mapError(() => new InputInvalid({ message: "the request could not be read" })),
        );
        const serveFailed = (cause: unknown) =>
          new StoreFailed({ message: `serve MCP: ${String(cause)}` });
        yield* Effect.tryPromise({ try: () => server.connect(transport), catch: serveFailed });
        const response = yield* Effect.tryPromise({
          try: () => transport.handleRequest(web),
          catch: serveFailed,
        });
        yield* Effect.tryPromise({
          try: () => Promise.all([transport.close(), server.close()]),
          catch: (cause) => new StoreFailed({ message: `close MCP: ${String(cause)}` }),
        });
        return HttpServerResponse.fromWeb(
          refusal === undefined
            ? response
            : new Response(response.body, { status: refusal, headers: response.headers }),
        );
      });
      return yield* program.pipe(
        // failure-policy: the MCP edge is where a refused request becomes the HTTP envelope, as on every route
        Effect.catchCause((cause) => {
          const failure = Cause.squash(cause);
          const parts = failedBody(failure);
          const extra =
            parts.code === "AUTH_REQUIRED" || parts.code === "AUTH_EXPIRED"
              ? { "www-authenticate": 'Bearer realm="nabom-log"' }
              : undefined;
          return logFailure("mcp failed", cause).pipe(
            Effect.as(respond(HTTP_STATUS[parts.code], failureOf(parts, requestId), false, extra)),
          );
        }),
      );
    });
  const refused = () =>
    Effect.gen(function* () {
      const requestId = `req_${yield* (yield* SecureRandom.SecureRandom).uuidV4()}`;
      return respond(
        405,
        failureOf({ code: "ROUTE_NOT_FOUND", message: "MCP here is POST /mcp" }, requestId),
        false,
        { allow: "POST" },
      );
    });
  return [
    HttpRouter.route("POST", "/mcp", handler),
    // no stream is opened by the server and there is no session to end: the spec answers these with 405
    HttpRouter.route("GET", "/mcp", refused),
    HttpRouter.route("DELETE", "/mcp", refused),
  ];
};
