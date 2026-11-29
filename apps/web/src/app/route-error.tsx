import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { m } from "~/shared/i18n/index.ts";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/shared/ui/index.ts";

/**
 * What a screen that threw as it was drawn shows in its place (the router's `defaultErrorComponent`): one calm sentence in
 * the app's words, and the two ways on, `다시 시도` and `처음으로`. The exception's own message is not shown (it is for
 * PostHog, `router.tsx`'s `defaultOnCatch`, and is English and about the code). `다시 시도` reads again what the
 * screen read and draws the screen once more; what was typed is on the device either way.
 */
export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  const client = useQueryClient();
  const retry = (): void => {
    void client.invalidateQueries();
    void router.invalidate();
    reset();
  };
  return (
    <Empty role="alert" className="flex-none px-page py-8">
      <EmptyHeader>
        <EmptyTitle className="text-title font-bold">{m.errors_render_title()}</EmptyTitle>
        <EmptyDescription>{m.errors_render_detail()}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="touch" onClick={retry}>
          {m.common_retry()}
        </Button>
        <Link
          to="/"
          className="inline-flex h-target items-center rounded-full px-5 text-label font-medium"
        >
          {m.errors_render_home()}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
