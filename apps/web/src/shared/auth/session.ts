/**
 * Sign-in with Google through the server's auth route (better-auth's protocol: `POST /api/auth/sign-in/social`
 * answers `{ url }`, the app goes there). The session is the server's cookie; the app only asks who it is. Signing
 * out is `device.ts`: it may have to wait for the server.
 */
import type { Whoami } from "@nabom/contract";
import { Data, Effect } from "effect";
import { call } from "../api/call.ts";
import { whoami } from "../api/operations.ts";
import { encodeJsonEffect, fetchEffect, runBrowser, tryPromise } from "../runtime/index.ts";
import { markSignInStarted } from "../telemetry/index.ts";
import { settleLogout } from "./device.ts";
import { safeRedirect } from "./redirect.ts";

class SignInError extends Data.TaggedError("SignInError")<{ readonly message: string }> {}

export const fetchWhoami = (signal?: AbortSignal): Promise<Whoami> =>
  call(whoami, undefined, signal);

/**
 * `redirect` is where the person goes once Google sends them back: the address they asked for before the login screen.
 * Only a path of this app counts (`safeRedirect`), any other is `/`. A refused account lands on the denied screen
 * with the same address, so the next try still goes there.
 */
export const signInWithGoogle = (redirect?: string): Promise<void> =>
  runBrowser(
    Effect.gen(function* () {
      const target = safeRedirect(redirect);
      // a sign-out still waiting for the server is finished first: the new login must not meet the old cookie
      const settled = yield* tryPromise(() => settleLogout()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
      if (!settled) return yield* Effect.fail(new SignInError({ message: "sign-in" }));
      markSignInStarted();
      const body = yield* Effect.orDie(
        encodeJsonEffect({
          provider: "google",
          callbackURL: `${window.location.origin}${target ?? "/"}`,
          errorCallbackURL: `${window.location.origin}/login/denied${
            target === undefined ? "" : `?redirect=${encodeURIComponent(target)}`
          }`,
        }),
      );
      const response = yield* fetchEffect("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        credentials: "same-origin",
      }).pipe(Effect.catchTag("BrowserFetchError", ({ cause }) => Effect.die(cause)));
      if (!response.ok) return yield* Effect.fail(new SignInError({ message: "sign-in" }));
      const parsed: unknown = yield* tryPromise(() => response.json()).pipe(
        Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
      );
      const url =
        typeof parsed === "object" && parsed !== null && "url" in parsed ? parsed.url : undefined;
      if (typeof url !== "string")
        return yield* Effect.fail(new SignInError({ message: "sign-in" }));
      window.location.assign(url);
    }),
  );
