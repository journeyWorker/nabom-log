/**
 * What the app does about the session, once, for every request of every screen (`shared/api` reports, this decides):
 *
 * - the gate: a sign-out that could not reach the server is finished before any other request leaves; while it
 *   cannot be, a request is a `NetworkError` and goes nowhere (F8);
 * - the end: the server says the login is over (401) or the invite is gone (403). The mark of who was signed in goes
 *   first, then what was read for them (the reads, their copy on the device, the photo files), then the login screen
 *   opens. With the login over (401) what they wrote and the server has not got stays in their own store and goes up
 *   when they sign in again (F7); with the invite gone (403) it can never go up, and is taken off the device with the
 *   rest, with no question to ask. Nothing is said about it on the login screen: it is the next person's too.
 *
 *   One end is acted on once, however many requests are answered with it, and none leaves after it until a person is
 *   signed in on the device again: the screen being left reads again what was taken from it, and those answers would
 *   ask for the login screen over and over before it could be drawn.
 *
 * The finish of a waiting sign-out is also tried whenever the connection may be back, so it does not wait for a request.
 * Another window of the device that signs the person out ends this window's session too, and one that signs a person in
 * takes this window, if it is at the login, on to where a signed-in person goes.
 */
import { Effect } from "effect";
import {
  ApiError,
  NetworkError,
  onSessionEnd,
  onUnsupported,
  gateRequests,
  REVOKED_CODE,
} from "~/shared/api/index.ts";
import { updateNow } from "~/shared/pwa/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  lapseSession,
  lastViewer,
  onViewerForgotten,
  onViewerTaken,
  safeRedirect,
  settleLogout,
  viewerQuery,
  viewerReplaced,
  wipeDevice,
} from "~/shared/auth/index.ts";
import { Event, telemetry } from "~/shared/telemetry/index.ts";
import { queryClient } from "./query-client.ts";
import { router } from "./router.tsx";

/** The end another window of the device came to, which the server has not told this one: as it would answer. */
const endedElsewhere = (): ApiError =>
  new ApiError(
    {
      code: "AUTH_EXPIRED",
      message: "the login ended in another window",
      hint: "sign in again",
      retryable: false,
    },
    401,
    "",
  );

export const startSession = (): (() => void) => {
  /* the refusal this window's session last ended with */
  let over: ApiError | undefined;
  /* it stands until a person is signed in on the device again (their mark); in a window another account has taken over, until the page is opened anew */
  const standingEnd = (): ApiError | undefined =>
    over !== undefined && (lastViewer() === undefined || viewerReplaced()) ? over : undefined;
  const stopGate = gateRequests(() =>
    runBrowser(
      Effect.gen(function* () {
        const end = standingEnd();
        if (end !== undefined) return yield* Effect.fail(end);
        const settled = yield* tryPromise(() => settleLogout()).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
        if (!settled) return yield* Effect.fail(new NetworkError());
      }),
    ),
  );
  const endSession = (refusal: ApiError): void => {
    const revoked = refusal.code === REVOKED_CODE;
    const end = standingEnd();
    // the invite found withdrawn after the login ran out is a further end: what they wrote goes too
    if (end !== undefined && (!revoked || end.code === REVOKED_CODE)) return;
    over = refusal;
    telemetry.track(Event.UserSessionEnded, { end_reason: revoked ? "revoked" : "expired" });
    telemetry.reset();
    // the mark and the reads go in this call's first step, before the login screen is asked for. In a window another account has taken over the 403 may be the answer about them, and what the first one wrote stays
    void (revoked && !viewerReplaced() ? wipeDevice(queryClient) : lapseSession(queryClient));
    // where the person was goes along, so the login ends there; not from a login screen, and not from the calendar's own address
    const { pathname, href } = router.state.location;
    const asked = pathname.startsWith("/login") ? undefined : safeRedirect(href);
    void router.navigate({
      to: revoked ? "/login/revoked" : "/login",
      search: asked === undefined || asked === "/" ? {} : { redirect: asked },
    });
  };
  // the server turns this build away as too old: the new build is fetched and the app is drawn again at once (D82); what waits to be sent is on the device
  const stopUnsupported = onUnsupported(() => void updateNow());
  const stopEnd = onSessionEnd(endSession);
  // another window of the device ended the person's session (it took the mark of who was signed in, and with a sign-out
  // their store) while this one still draws them: it lets go of what it holds of them and opens the login, as it does
  // when the server tells it
  const stopForgotten = onViewerForgotten(() => {
    if (queryClient.getQueryData(viewerQuery.queryKey) !== undefined) endSession(endedElsewhere());
  });
  // another window of the device signed a person in while this one shows the login: the login route's own rule sends a
  // signed-in person on (`routes/login.index.tsx`: where they were going, else the calendar), and the calendar asks the
  // server who it is. The revoked and denied screens are not this one: they stay, as the route says
  const stopTaken = onViewerTaken(() => {
    if (/^\/login\/?$/.test(router.state.location.pathname)) void router.invalidate();
  });
  const settle = () => void settleLogout();
  const visible = () => {
    if (document.visibilityState === "visible") settle();
  };
  settle();
  window.addEventListener("online", settle);
  document.addEventListener("visibilitychange", visible);
  return () => {
    stopGate();
    stopEnd();
    stopUnsupported();
    stopForgotten();
    stopTaken();
    window.removeEventListener("online", settle);
    document.removeEventListener("visibilitychange", visible);
  };
};
