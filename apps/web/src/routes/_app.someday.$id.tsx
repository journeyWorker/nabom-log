import { createFileRoute } from "@tanstack/react-router";
import { SomedayEditPage } from "~/pages/someday/index.ts";

/** One plan waiting in 언젠가, at the address of its id, so it opens again from a reload and from a link. */
export const Route = createFileRoute("/_app/someday/$id")({
  component: function SomedayEditRoute() {
    const { id } = Route.useParams();
    return <SomedayEditPage id={id} />;
  },
});
