import { createFileRoute, Outlet } from "@tanstack/react-router";
import { loginSearch } from "~/shared/auth/index.ts";

/**
 * The login screens (they have no head, so no status slot: the sign-out the server has not heard yet is said by the page itself).
 * `?redirect=` is the address the person asked for before they were stopped here: only a path of this app is kept
 * (`safeRedirect`), so the address cannot send anyone elsewhere.
 */
export const Route = createFileRoute("/login")({
  validateSearch: loginSearch,
  component: () => <Outlet />,
});
