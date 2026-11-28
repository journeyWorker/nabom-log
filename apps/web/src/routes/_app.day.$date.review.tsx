import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { ReviewPage } from "~/pages/review/index.ts";
import { isLocalDate, todayOf } from "~/shared/lib/dates.ts";

/**
 * The look back of one day, at the address of the day, over the day (`/day`, which draws the day behind it). A day ahead has
 * none: its address is the day.
 */
export const Route = createFileRoute("/_app/day/$date/review")({
  beforeLoad: ({ params }) => {
    if (!isLocalDate(params.date)) throw notFound();
    if (params.date > todayOf())
      throw redirect({ to: "/day/$date", params: { date: params.date }, replace: true });
  },
  component: function ReviewRoute() {
    const { date } = Route.useParams();
    return <ReviewPage date={date} />;
  },
});
