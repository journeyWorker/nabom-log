import { createFileRoute, redirect } from "@tanstack/react-router";

/** The app opens on the day tab, at today (승상's decision; 서비스 설계 01 1절): the bare address goes there and leaves no entry behind. */
export const Route = createFileRoute("/_app/")({
  beforeLoad: () => {
    throw redirect({ to: "/day", replace: true });
  },
});
