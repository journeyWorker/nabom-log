import { CoreErrors } from "@monotide/atip";
import { FailureEnvelope, SuccessEnvelope } from "@nabom/contract";
import { Context, Duration, Effect, type Ref, Result, Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { rowOf, ServerUnavailable } from "./failures.ts";

/**
 * The server the commands of one invocation talk to and the token they speak with (`NABOM_TOKEN`). Provided by the
 * runner; the handlers never read the environment.
 */
export class Api extends Context.Service<
  Api,
  { readonly base: string; readonly token: string | undefined }
>()("@nabom/cli/client/Api") {}

/** The idempotency key nabom made for a write that was given none: the runner shows it, so the write can be repeated. */
export class MadeKey extends Context.Service<MadeKey, Ref.Ref<string | undefined>>()(
  "@nabom/cli/client/MadeKey",
) {}

/** What every CLI command needs from the HTTP client boundary: the server, its transport, and where a made key is told. */
export type ClientRequirements = Api | HttpClient.HttpClient | MadeKey;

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

const encodeBody = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

const urlOf = (base: string, request: ApiRequest): string => {
  const search = new URLSearchParams(request.search.map(([name, value]) => [name, value]));
  const query = search.size === 0 ? "" : `?${search.toString()}`;
  return `${base.replace(/\/+$/, "")}${request.path}${query}`;
};

/** The request over HTTP: the status and the text of whatever answered. */
const send = Effect.fnUntraced(function* (
  base: string,
  token: string | undefined,
  request: ApiRequest,
) {
  const client = yield* HttpClient.HttpClient;
  const headers = {
    accept: "application/json",
    ...(token === undefined || token === "" ? {} : { authorization: `Bearer ${token}` }),
    ...(request.key === undefined ? {} : { "idempotency-key": request.key }),
  };
  const bare = HttpClientRequest.make(request.method)(urlOf(base, request), { headers });
  const outgoing =
    request.body === undefined
      ? bare
      : HttpClientRequest.bodyText(
          bare,
          // a body is made of the arguments, which are JSON values
          yield* Effect.orDie(encodeBody(request.body)),
          "application/json",
        );
  const response = yield* client.execute(outgoing).pipe(
    // the server is the person's own: no trace header of ours goes with the request
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    // failure-policy: a transport failure is the CLI's own code, SERVER_UNAVAILABLE, with the cause in its message
    Effect.mapError((error) =>
      ServerUnavailable.make({
        message: `cannot reach ${base}: ${String(error.reason._tag === "TransportError" ? error.reason.cause : error)}`,
      }),
    ),
  );
  const text = yield* response.text.pipe(
    // failure-policy: a body that cannot be read is the same transport failure
    Effect.mapError((error) =>
      ServerUnavailable.make({ message: `the answer of ${base} was cut off: ${String(error)}` }),
    ),
  );
  return { status: response.status, text };
});

/**
 * Calls one operation over HTTP and answers its `data`. The server is the authority: a failure envelope becomes the
 * same code here (the contract's rows), with the server's message, field, expected set and hint. A transport failure,
 * or an answer that is no nabom envelope for this operation, is `SERVER_UNAVAILABLE`; a code this nabom does not know
 * is `INTERNAL`. A command of a person's own records without a token is refused before any request.
 */
export const call = Effect.fn("Cli.call")(function* (request: ApiRequest) {
  const { base, token } = yield* Api;
  const signIn = rowOf("AUTH_REQUIRED");
  if (request.member && (token === undefined || token === "") && signIn !== undefined)
    return yield* signIn.fail({
      message:
        "NABOM_TOKEN is not set: this command reads or writes your own records and needs a token",
      hint: {
        text: "Make a token in the settings of the app (signed in with Google), then run it with NABOM_TOKEN=<the token>",
      },
    });
  const { status, text } = yield* send(base, token, request).pipe(
    Effect.timeoutOrElse({
      duration: REQUEST_TIMEOUT,
      orElse: () =>
        ServerUnavailable.fail({
          message: `cannot reach ${base}: no answer within ${Duration.format(REQUEST_TIMEOUT)}`,
        }),
    }),
  );
  const envelope = Schema.decodeResult(
    Schema.fromJsonString(Schema.Union([SuccessEnvelope(request.output), FailureEnvelope])),
  )(text);
  if (Result.isFailure(envelope))
    return yield* ServerUnavailable.fail({
      message: `${base} answered HTTP ${status} with something that is not a nabom envelope for ${request.method} ${request.path}`,
    });
  const answer = envelope.success;
  if (answer.ok) return answer.data;
  const { code, message, hint, field, expected } = answer.error;
  const row = rowOf(code);
  if (row === undefined)
    return yield* CoreErrors.INTERNAL.fail({
      message: `${base} answered ${code}: ${message}; update nabom: this server knows a failure it does not`,
    });
  return yield* row.fail({
    message,
    hint: { text: hint },
    // atip's `field` is a JSON pointer; the server names a header or a parameter by its word
    ...(field === undefined ? {} : { field: field.startsWith("/") ? field : `/${field}` }),
    ...(expected === undefined ? {} : { expected }),
  });
});
