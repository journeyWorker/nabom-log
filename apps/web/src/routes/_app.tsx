import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import posthog from "posthog-js";
import { safeRedirect, useViewer, viewerQuery } from "~/shared/auth/index.ts";
import { ApiError } from "~/shared/api/index.ts";
import { warmDeviceRows } from "~/shared/outbox/index.ts";
import { AppShell } from "~/widgets/app-shell/index.ts";
import { AppPending } from "./-app-pending.tsx";
import { posthogEnabled } from "./__root.tsx";

/**
 * The signed-in layout is the earliest browser boundary where the server-verified
 * viewer is available. Identifying here also restores identity after a refresh.
 */
function IdentifiedApp() {
  const viewer = useViewer().data;
  const identified = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!posthogEnabled || viewer === undefined || identified.current === viewer.id) return;

    if (identified.current !== undefined) posthog.reset();
    posthog.identify(viewer.id);
    identified.current = viewer.id;
  }, [viewer]);

  return <AppShell />;
}

/**
 * Everything but the login screens needs a signed-in person; the server's answer decides where an unsigned one goes.
 * The address asked for goes along (`?redirect=`), so the login ends there. The first screen's own address (`/`, `/day`) is not
 * worth carrying: `/` is where a login ends without it.
 */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    let owner: string;
    try {
      owner = (await context.queryClient.ensureQueryData(viewerQuery)).id;
    } catch (error) {
      const asked = safeRedirect(location.href);
      const search =
        asked === undefined || asked === "/" || asked === "/day" ? {} : { redirect: asked };
      if (error instanceof ApiError && error.code === "MEMBER_DENIED")
        throw redirect({ to: "/login/revoked", search });
      throw redirect({ to: "/login", search });
    }
    /* the writes that wait on the device are read before the first screen is drawn: a screen drawn without them shows a row a frame after the page */
    await warmDeviceRows(owner).catch(() => undefined); // failure-policy: a store that does not answer leaves the screens to draw without them until it does
  },
  /* while the person is being read, `AppPending` draws their frame when the device knows who they are, and the bare paper when it does not: it is drawn from the first moment (a wait with nothing on the paper is not a place to put the frame of a screen) */
  pendingMs: 0,
  pendingComponent: AppPending,
  component: IdentifiedApp,
});
