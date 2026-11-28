import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoginPage } from "~/pages/login/index.ts";
import { knownViewer, loginSearch } from "~/shared/auth/index.ts";

/**
 * A person this device knows is signed in has nothing to do here: they go where they were going (`?redirect=`) or to
 * the calendar. The server is not asked: its answer on this screen would end the session again and come back here. A
 * stale mark is the server's 401 on the calendar, which lets it go (`app/session.ts`). The revoked and denied screens
 * are not this one: they stay.
 */
export const Route = createFileRoute("/login/")({
  validateSearch: loginSearch,
  beforeLoad: ({ context, search }) => {
    if (knownViewer(context.queryClient) !== undefined)
      throw redirect({ href: search.redirect ?? "/" });
  },
  component: function Login() {
    const { redirect: target } = Route.useSearch();
    return <LoginPage reason="signed-out" redirect={target} />;
  },
});
