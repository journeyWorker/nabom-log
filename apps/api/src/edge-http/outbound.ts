import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { ExceptionPostFailed, ExceptionSender } from "../exception-report.ts";

/** The exception sender over the platform's `fetch`. No trace header of ours goes to the other service. */
export const ExceptionSenderHttp: Layer.Layer<ExceptionSender> = Layer.effect(
  ExceptionSender,
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    return {
      post: Effect.fn("ExceptionSenderHttp.post")(function* (url: string, body: string) {
        yield* client
          .execute(
            HttpClientRequest.post(url).pipe(HttpClientRequest.bodyText(body, "application/json")),
          )
          .pipe(
            Effect.provideService(HttpClient.TracerPropagationEnabled, false),
            Effect.mapError(
              (error) =>
                new ExceptionPostFailed({
                  cause: error.reason._tag === "TransportError" ? error.reason.cause : error,
                }),
            ),
          );
      }),
    };
  }),
).pipe(Layer.provide(FetchHttpClient.layer));
