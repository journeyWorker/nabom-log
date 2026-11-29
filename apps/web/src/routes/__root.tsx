import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import posthog from "posthog-js";
import { PostHogErrorBoundary, PostHogProvider } from "posthog-js/react";
import { m } from "~/shared/i18n/index.ts";
import { Toasts } from "~/shared/ui/index.ts";

const posthogToken = import.meta.env["VITE_PUBLIC_POSTHOG_PROJECT_TOKEN"];
const posthogHost = import.meta.env["VITE_PUBLIC_POSTHOG_HOST"];
export const posthogEnabled = Boolean(posthogToken && posthogHost);

if (import.meta.env.DEV && typeof window !== "undefined") {
  if (!posthogToken) {
    console.error(
      "VITE_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
    );
  }

  if (!posthogHost) {
    console.error(
      "VITE_PUBLIC_POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_PUBLIC_POSTHOG_HOST is configured",
    );
  }
}

if (posthogEnabled) {
  posthog.init(posthogToken, {
    api_host: posthogHost,
    capture_exceptions: true,
    debug: import.meta.env.DEV,
    logs: {
      serviceName: "nabom-web",
      environment: import.meta.env.PROD ? "production" : "development",
    },
  });
  posthog.logger.info("web_log_capture_initialized", { runtime: "browser" });
}

function RootComponent() {
  const content = (
    <>
      <Outlet />
      <Toasts />
    </>
  );

  return posthogEnabled ? (
    <PostHogProvider client={posthog}>
      <PostHogErrorBoundary fallback={<main>Something went wrong. Please try again later.</main>}>
        {content}
      </PostHogErrorBoundary>
    </PostHogProvider>
  ) : (
    content
  );
}

export const Route = createRootRouteWithContext<{ readonly queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: () => (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-page text-center">
      <p className="text-title font-bold">{m.errors_not_found_title()}</p>
      <p className="text-label text-muted-foreground">{m.errors_not_found_detail()}</p>
      <Link
        to="/"
        className="inline-flex h-target items-center rounded-full bg-selected px-5 text-label font-medium"
      >
        {m.common_tab_calendar()}
      </Link>
    </main>
  ),
});
