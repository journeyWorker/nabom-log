import { Context, type Effect, Schema } from "effect";

/** A browser's push subscription: where to send, and the keys the message is encrypted for (RFC 8291). Both keys are base64url. */
export interface PushTarget {
  readonly endpoint: string;
  /** The device's public key, an uncompressed P-256 point. */
  readonly p256dh: string;
  /** The device's 16 random bytes. */
  readonly auth: string;
}

/** What the notification says: the first sentence is the title and the second the body; a tap opens `url`. */
export interface PushMessage {
  readonly title: string;
  readonly body?: string;
  readonly url: string;
}

/** The push service did not take the message and it may be tried again later: it did not answer, said to wait, or refused the server. */
export class PushFailed extends Schema.TaggedError<PushFailed>()("PushFailed", {
  message: Schema.String,
}) {}

/**
 * `sent`: the push service took the message. `gone`: it answered 404 or 410, so the subscription is dead and its line is
 * deleted (a person who took the permission back, or uninstalled the app).
 */
export type PushOutcome = "sent" | "gone";

export interface PushSenderShape {
  /** Whether this deployment has a VAPID key pair: without one nothing is sent and a notice stays pending. */
  readonly configured: boolean;
  readonly send: (
    target: PushTarget,
    message: PushMessage,
  ) => Effect.Effect<PushOutcome, PushFailed>;
}

/** Needed by the daily weather work: where a notice becomes a notification on a device (Web Push, VAPID). */
export class PushSender extends Context.Service<PushSender, PushSenderShape>()(
  "@nabom/application/ports/push-sender/PushSender",
) {}
