import {
  PushFailed,
  PushSender,
  type PushMessage,
  type PushOutcome,
  type PushTarget,
} from "@nabom/application";
import { Clock, Duration, Effect, Layer } from "effect";
import { encryptPush, MAX_PLAINTEXT_BYTES } from "./encrypt.ts";
import { vapidSigner, type VapidKeys } from "./vapid.ts";

export interface PushSenderWebPushConfig extends VapidKeys {
  /** The Worker's `fetch`; a test passes one of its own. */
  readonly fetch: (input: string, init: RequestInit) => Promise<Response>;
}

const REQUEST_TIMEOUT = Duration.seconds(10);

const encoder = new TextEncoder();

/** A key pair is configured: messages are encrypted for the device (RFC 8291) and sent signed with VAPID (RFC 8292). */
export const PushSenderWebPush = (config: PushSenderWebPushConfig): Layer.Layer<PushSender> => {
  const authorization = vapidSigner(config);
  return Layer.succeed(PushSender, {
    configured: true,
    send: Effect.fn("PushSenderWebPush.send")(function* (target: PushTarget, message: PushMessage) {
      const url = URL.parse(target.endpoint);
      if (url === null) {
        return yield* new PushFailed({ message: "the subscription's endpoint is not a URL" });
      }
      // what a log may show of a subscription: the push service, never the secret path after it
      const host = url.host;
      const payload = encoder.encode(
        JSON.stringify({
          title: message.title,
          ...(message.body === undefined ? {} : { body: message.body }),
          url: message.url,
        }),
      );
      if (payload.byteLength > MAX_PLAINTEXT_BYTES) {
        return yield* new PushFailed({
          message: `the notification is ${payload.byteLength} bytes, more than the ${MAX_PLAINTEXT_BYTES} a push takes`,
        });
      }
      const nowSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1000);
      const response = yield* Effect.tryPromise({
        try: async () => {
          const body = await encryptPush(payload, target);
          return config.fetch(target.endpoint, {
            method: "POST",
            headers: {
              Authorization: await authorization(url.origin, nowSeconds),
              "Content-Encoding": "aes128gcm",
              "Content-Type": "application/octet-stream",
              TTL: "86400",
              Urgency: "normal",
            },
            body,
            signal: AbortSignal.timeout(Duration.toMillis(REQUEST_TIMEOUT)),
          });
        },
        catch: (error) =>
          new PushFailed({
            message:
              error instanceof Error && error.name === "TimeoutError"
                ? `${host} did not answer in ${Duration.toMillis(REQUEST_TIMEOUT)} ms`
                : `the push to ${host} could not be made (${error instanceof Error ? error.name : "unknown"})`,
          }),
      });
      // the answer's body is not read: the status says it all
      yield* Effect.tryPromise({
        try: () => response.body?.cancel() ?? Promise.resolve(),
        catch: () =>
          new PushFailed({ message: `${host} answered and its body could not be closed` }),
      }).pipe(Effect.ignore({ log: "Warn", message: "a push answer's body was not closed" }));
      if (response.ok) return "sent" as const satisfies PushOutcome;
      if (response.status === 404 || response.status === 410) {
        return "gone" as const satisfies PushOutcome;
      }
      return yield* new PushFailed({ message: `${host} answered ${response.status}` });
    }),
  });
};

/** No VAPID key pair in this deployment: nothing is sent, and a notice stays pending. */
export const PushSenderUnset: Layer.Layer<PushSender> = Layer.succeed(PushSender, {
  configured: false,
  send: Effect.fn("PushSenderUnset.send")(function* () {
    return yield* new PushFailed({ message: "no VAPID key" });
  }),
});
