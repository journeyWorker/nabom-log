import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import { Toasts } from "~/shared/ui/index.ts";
import { WaitMark } from "~/widgets/app-shell/index.ts";

export const Route = createRootRouteWithContext<{ readonly queryClient: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      {/* the sign of a long wait while the app opens: it outlasts the frame it is shown in, so it can fade out */}
      <WaitMark />
      <Toasts />
    </>
  ),
  notFoundComponent: () => (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-margin text-center">
      <p className="text-title font-bold">{m.errors_not_found_title()}</p>
      <p className="text-label text-muted-foreground">{m.errors_not_found_detail()}</p>
      <Link
        to="/day"
        className="inline-flex h-target items-center rounded-full bg-selected px-5 text-label font-medium"
      >
        {m.common_tab_day()}
      </Link>
    </main>
  ),
});
