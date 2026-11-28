import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "~/pages/login/index.ts";
import { loginSearch } from "~/shared/auth/index.ts";

export const Route = createFileRoute("/login/revoked")({
  validateSearch: loginSearch,
  component: function Login() {
    const { redirect } = Route.useSearch();
    return <LoginPage reason="revoked" redirect={redirect} />;
  },
});
