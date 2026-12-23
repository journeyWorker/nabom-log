import { Authenticator, admit, type JournalReader } from "@nabom/application";
import {
  AuthRequired,
  failureOf,
  failureParts,
  isKnownFailure,
  QueryInvalid,
  successOf,
} from "@nabom/contract";
import { type AppOperation, IdempotencyKey, InputInvalid, StoreFailed } from "@nabom/kernel";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Cause, Effect, Result, Schema } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import { z } from "zod";
import { PromiseBridge } from "../promise-bridge.ts";
import { checkClient, logFailure, respond } from "../respond.ts";
import { runOperation } from "../run.ts";
import { HTTP_STATUS } from "../status.ts";
import { isTextRequest, redactTexts } from "./redact.ts";
import { type Tool, toolsOf } from "./tools.ts";

/**
 * MCP over HTTP (no `sessionIdGenerator`, so stateless): the official SDK's `McpServer` behind `WebStandardStreamableHTTPServerTransport`, stateless (a server
 * and a transport for each request, no session) and answering JSON. The protocol (the `Accept` and
 * `MCP-Protocol-Version` headers, JSON-RPC, `tools/list`) is the SDK's. What is ours is here: a token is the only way
 * in, a tool is a plugin and `{op, args}` names one of its operations, and the answer is the HTTP document of that
 * operation. Everything MCP is in this folder, so that a new revision of the protocol is a change of one place.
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

const textOf = (envelope: unknown): string => JSON.stringify(envelope);

export const mcpRoutes = <R>(operations: ReadonlyArray<AppOperation<R>>) => {
  const tools = toolsOf(operations);
  const handler = (request: HttpServerRequest.HttpServerRequest) =>
    Effect.gen(function* () {
      const requestId = `req_${crypto.randomUUID()}`;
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
        const server = new McpServer(
          { name: SERVER_NAME, version: "1.0" },
          { instructions: INSTRUCTIONS },
        );
        for (const tool of tools)
          server.registerTool(
            tool.name,
            {
              description: tool.description,
              inputSchema: {
                op: z.string().meta({ enum: [...tool.operations.keys()] }),
                args: z.record(z.string(), z.unknown()).optional(),
              },
            },
            async ({ op, args }) => {
              const done = await run(
                services,
                callOperation(tool, who, requestId, op, args ?? {}).pipe(
                  Effect.map((output) => ({ ok: true as const, ...output })),
                  // failure-policy: a call that fails is an answer of the tool: a known failure by its code, a defect logged and told as INTERNAL
                  Effect.catchCause((cause) => {
                    const failure = Cause.squash(cause);
                    return logFailure("an MCP call failed", cause).pipe(
                      Effect.as({ ok: false as const, failure }),
                    );
                  }),
                ),
              );
              if (done.ok)
                return {
                  content: [
                    {
                      type: "text" as const,
                      text: textOf(successOf(done.data, requestId, done.acked)),
                    },
                  ],
                };
              const parts = failedBody(done.failure);
              const status = HTTP_STATUS[parts.code];
              if (status === 401 || status === 403) refusal = status;
              return {
                content: [{ type: "text" as const, text: textOf(failureOf(parts, requestId)) }],
                isError: true,
              };
            },
          );
        const transport = new WebStandardStreamableHTTPServerTransport({
          enableJsonResponse: true,
        });
        const web = yield* HttpServerRequest.toWeb(request).pipe(
          Effect.mapError(() => new InputInvalid({ message: "the request could not be read" })),
        );
        const response = yield* Effect.tryPromise({
          try: async () => {
            await server.connect(transport);
            return await transport.handleRequest(web);
          },
          catch: (cause) => new StoreFailed({ message: `serve MCP: ${String(cause)}` }),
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
    Effect.succeed(
      respond(
        405,
        failureOf(
          { code: "ROUTE_NOT_FOUND", message: "MCP here is POST /mcp" },
          `req_${crypto.randomUUID()}`,
        ),
        false,
        { allow: "POST" },
      ),
    );
  return [
    HttpRouter.route("POST", "/mcp", handler),
    // no stream is opened by the server and there is no session to end: the spec answers these with 405
    HttpRouter.route("GET", "/mcp", refused),
    HttpRouter.route("DELETE", "/mcp", refused),
  ];
};
