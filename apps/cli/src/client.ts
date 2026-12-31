import { CommandFailure } from "@journeykit/atip";
import { AuthRequiredCode, FailureEnvelope, InternalCode, SuccessEnvelope } from "@nabom/contract";
import { Context, Duration, Effect, Result, Schema } from "effect";
import { ServerUnavailable, rowOf } from "./failures.ts";

/**
 * The server the commands of one invocation talk to and the token they speak with (`NABOM_TOKEN`). Provided by the
 * runner; the handlers never read the environment.
 */
export class Api extends Context.Service<
  Api,
  { readonly base: string; readonly token: string | undefined }
>()("@nabom/cli/client/Api") {}

/** A request of an operation: its route, the URL's parameters, a JSON body, and the key of a write. */
export interface ApiRequest {
  readonly method: "GET" | "QUERY" | "POST" | "PATCH" | "DELETE";
  readonly path: string;
  readonly search: ReadonlyArray<readonly [string, string]>;
  readonly body?: unknown;
  /** The `Idempotency-Key` of a write that needs one. */
  readonly key?: string;
  /** The operation is for a person's own records: it is refused here, before any request, when there is no token. */
  readonly member: boolean;
  /** The schema of the answer's `data`: the operation's `output`, free of services. */
  readonly output: Schema.Decoder<unknown>;
}

/** How long one request may take before the server counts as not answering. */
const REQUEST_TIMEOUT = Duration.seconds(30);

const urlOf = (base: string, request: ApiRequest): string => {
  const search = new URLSearchParams(request.search.map(([name, value]) => [name, value]));
  const query = search.size === 0 ? "" : `?${search.toString()}`;
  return `${base.replace(/\/+$/, "")}${request.path}${query}`;
};

/** The refusal of a command that needs a login when `NABOM_TOKEN` is not set. Nothing is sent. */
const tokenMissing = AuthRequiredCode.make({
  message:
    "NABOM_TOKEN is not set: this command reads or writes your own records and needs a token",
  hint: "Make a token in the settings of the app (signed in with Google), then run it with NABOM_TOKEN=<the token>",
});

/**
 * Calls one operation over HTTP and answers its `data`. The server is the authority: a failure envelope becomes the
 * same code here (the contract's rows), with the server's message, field, expected set and hint. A transport failure,
 * or an answer that is no nabom envelope for this operation, is `SERVER_UNAVAILABLE`; a code this nabom does not know
 * is `INTERNAL`. A command of a person's own records without a token is refused before any request.
 */
export const call = Effect.fn("Cli.call")(function* (request: ApiRequest) {
  const { base, token } = yield* Api;
  if (request.member && (token === undefined || token === "")) return yield* tokenMissing;
  const headers: Record<string, string> = {
    accept: "application/json",
    ...(request.body === undefined ? {} : { "content-type": "application/json" }),
    ...(token === undefined || token === "" ? {} : { authorization: `Bearer ${token}` }),
    ...(request.key === undefined ? {} : { "idempotency-key": request.key }),
  };
  const response = yield* Effect.tryPromise({
    try: (signal) =>
      fetch(urlOf(base, request), {
        method: request.method,
        headers,
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(Duration.toMillis(REQUEST_TIMEOUT))]),
      }),
    // failure-policy: a transport failure is the CLI's own code, SERVER_UNAVAILABLE, with the cause in its message
    catch: (cause) => ServerUnavailable.make({ message: `cannot reach ${base}: ${String(cause)}` }),
  });
  const text = yield* Effect.tryPromise({
    try: () => response.text(),
    // failure-policy: a body that cannot be read is the same transport failure
    catch: (cause) =>
      ServerUnavailable.make({ message: `the answer of ${base} was cut off: ${String(cause)}` }),
  });
  const envelope = Schema.decodeResult(
    Schema.fromJsonString(Schema.Union([SuccessEnvelope(request.output), FailureEnvelope])),
  )(text);
  if (Result.isFailure(envelope))
    return yield* ServerUnavailable.fail({
      message: `${base} answered HTTP ${response.status} with something that is not a nabom envelope for ${request.method} ${request.path}`,
    });
  const answer = envelope.success;
  if (answer.ok) return answer.data;
  const { code, message, hint, field, expected } = answer.error;
  const row = rowOf(code);
  if (row === undefined)
    return yield* InternalCode.fail({
      message: `${base} answered ${code}: ${message}`,
      hint: "Update nabom: this server knows a failure it does not",
    });
  return yield* new CommandFailure({
    code: row.code,
    message,
    hint,
    ...(field === undefined ? {} : { field }),
    ...(expected === undefined ? {} : { expected }),
  });
});
