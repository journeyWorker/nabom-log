/**
 * The browser's side of Web Push: whether this browser can take notifications at all, and the subscription of the app's
 * service worker. On an iPhone the browser has a `PushManager` only for an app opened from the home screen, so what cannot
 * take them is told by the browser itself: there is nothing to detect by the name of a device.
 */
import { Data, Effect } from "effect";
import { newId } from "~/shared/lib/ids.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";

class PushSubscriptionKeysError extends Data.TaggedError("PushSubscriptionKeysError")<{
  readonly message: string;
}> {}

export const pushSupported = (): boolean =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

/** The key as the browser wants it: bytes of the base64url the server gives. */
const keyBytes = (publicKey: string): Uint8Array<ArrayBuffer> => {
  const base64 = publicKey.replaceAll("-", "+").replaceAll("_", "/");
  const text = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
};

/** The subscription this device has with the app's worker, if it has one; rejects with `signal`'s reason once it aborts. */
export const currentSubscription = (signal?: AbortSignal): Promise<PushSubscription | null> =>
  runBrowser(
    Effect.gen(function* () {
      const registration = yield* tryPromise(() => navigator.serviceWorker.ready);
      signal?.throwIfAborted();
      const subscription = yield* tryPromise(() => registration.pushManager.getSubscription());
      signal?.throwIfAborted();
      return subscription;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );

/** What the contract takes of a subscription: its address and its two keys. */
export interface SubscriptionParts {
  readonly id: string;
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
}

/** What the server keeps of `subscription`, under an id of its own; none when the browser gives no keys for it. */
export const partsOf = (subscription: PushSubscription): SubscriptionParts | undefined => {
  const { endpoint, keys } = subscription.toJSON();
  const p256dh = keys?.["p256dh"];
  const auth = keys?.["auth"];
  return endpoint === undefined || p256dh === undefined || auth === undefined
    ? undefined
    : { id: newId("psb"), endpoint, p256dh, auth };
};

/** Subscribes this device (the permission is already given) and names what the server keeps of it. */
export const subscribe = (publicKey: string): Promise<SubscriptionParts> =>
  runBrowser(
    Effect.gen(function* () {
      const registration = yield* tryPromise(() => navigator.serviceWorker.ready);
      const existing = yield* tryPromise(() => registration.pushManager.getSubscription());
      const subscription =
        existing ??
        (yield* tryPromise(() =>
          registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes(publicKey),
          }),
        ));
      const parts = partsOf(subscription);
      if (parts === undefined)
        return yield* Effect.fail(
          new PushSubscriptionKeysError({ message: "the browser's subscription has no keys" }),
        );
      return parts;
    }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
  );
