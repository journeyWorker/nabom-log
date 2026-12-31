import { createFileRoute, redirect } from "@tanstack/react-router";
import { Effect } from "effect";
import { safeRedirect, viewerQuery } from "~/shared/auth/index.ts";
import { ApiError } from "~/shared/api/index.ts";
import { repeatDaysFor } from "~/entities/plan-item/index.ts";
import { appliedRows, waitingRowsOf, warmDeviceRows } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { AppShell } from "~/widgets/app-shell/index.ts";
import { AppPending } from "./-app-pending.tsx";

/**
 * Everything but the login screens needs a signed-in person; the server's answer decides where an unsigned one goes.
 * The address asked for goes along (`?redirect=`), so the login ends there. The first screen's own address (`/`, `/day`) is not
 * worth carrying: `/` is where a login ends without it.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: ({ context, location }) =>
    runBrowser(
      Effect.gen(function* () {
        const owner = yield* tryPromise(() =>
          context.queryClient.ensureQueryData(viewerQuery),
        ).pipe(
          Effect.map((viewer) => viewer.id),
          Effect.catchTag("BrowserOperationError", ({ cause }) => {
            const asked = safeRedirect(location.href);
            const search =
              asked === undefined || asked === "/" || asked === "/day" ? {} : { redirect: asked };
            if (cause instanceof ApiError && cause.code === "MEMBER_DENIED")
              return Effect.die(redirect({ to: "/login/revoked", search }));
            return Effect.die(redirect({ to: "/login", search }));
          }),
        );
        /* the writes that wait on the device are read before the first screen is drawn: a screen drawn without them shows a row a frame after the page */
        yield* tryPromise(() => warmDeviceRows(owner)).pipe(
          // failure-policy: a store that does not answer leaves the screens to draw without them until it does
          Effect.catchTag("BrowserOperationError", () => Effect.void),
        );
        /* a repeat among them, or among the ones the server has and the reads do not yet, is drawn with all its days from the first screen on */
        yield* tryPromise(() => repeatDaysFor([...waitingRowsOf(owner), ...appliedRows()])).pipe(
          Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause)),
        );
      }),
    ),
  /* while the person is being read, `AppPending` draws their frame when the device knows who they are, and the bare paper when it does not: it is drawn from the first moment (a wait with nothing on the paper is not a place to put the frame of a screen) */
  pendingMs: 0,
  /* the router keeps a pending screen up for 500 ms by default once it is drawn; the frame here is the screen's own, so the screen replaces it the moment the person is read */
  pendingMinMs: 0,
  pendingComponent: AppPending,
  component: AppShell,
});
