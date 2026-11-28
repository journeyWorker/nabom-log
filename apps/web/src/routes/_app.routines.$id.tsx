import { createFileRoute } from "@tanstack/react-router";
import { RoutineEditPage } from "~/pages/routines/index.ts";

/** One routine to change, at the address of its id, so it opens again from a reload and from a link. */
export const Route = createFileRoute("/_app/routines/$id")({
  component: function RoutineEditRoute() {
    const { id } = Route.useParams();
    return <RoutineEditPage id={id} />;
  },
});
