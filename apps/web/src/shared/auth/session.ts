/**
 * Sign-in with Google through the server's auth route (better-auth's protocol: `POST /api/auth/sign-in/social`
 * answers `{ url }`, the app goes there). The session is the server's cookie; the app only asks who it is. Signing
 * out is `device.ts`: it may have to wait for the server.
 */
import type { Whoami } from "@nabom/contract";
import { call } from "../api/call.ts";
import { whoami } from "../api/operations.ts";
import { markSignInStarted } from "../telemetry/index.ts";
import { settleLogout } from "./device.ts";
import { safeRedirect } from "./redirect.ts";

export const fetchWhoami = (signal?: AbortSignal): Promise<Whoami> =>
  call(whoami, undefined, signal);

/**
 * `redirect` is where the person goes once Google sends them back: the address they asked for before the login screen.
 * Only a path of this app counts (`safeRedirect`), any other is `/`. A refused account lands on the denied screen
 * with the same address, so the next try still goes there.
 */
export const signInWithGoogle = async (redirect?: string): Promise<void> => {
  const target = safeRedirect(redirect);
  // a sign-out still waiting for the server is finished first: the new login must not meet the old cookie
  if (!(await settleLogout())) throw new Error("sign-in");
  markSignInStarted();
  const response = await fetch("/api/auth/sign-in/social", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: "google",
      callbackURL: `${window.location.origin}${target ?? "/"}`,
      errorCallbackURL: `${window.location.origin}/login/denied${
        target === undefined ? "" : `?redirect=${encodeURIComponent(target)}`
      }`,
    }),
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("sign-in");
  const body: unknown = await response.json();
  const url = typeof body === "object" && body !== null && "url" in body ? body.url : undefined;
  if (typeof url !== "string") throw new Error("sign-in");
  window.location.assign(url);
};
