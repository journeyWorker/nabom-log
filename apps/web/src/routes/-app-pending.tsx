import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlbumPending } from "~/pages/album/index.ts";
import { GrowthPending } from "~/pages/growth/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { isLocalDate, isYearMonth, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { knownViewer } from "~/shared/auth/index.ts";
import { AppBar, Skeleton, Spinner } from "~/shared/ui/index.ts";
import { AppFrame, DayFrame, PendingFrame } from "~/widgets/app-shell/index.ts";

/** The screens that open as a page under a header of their own: what the header says while the app opens. */
const PAGE_TITLES: Readonly<Record<string, Say>> = {
  "/routines": m.routine_manage,
  "/settings": m.settings_title,
  "/settings/export": m.backup_export_title,
  "/settings/import": m.backup_import_title,
  "/settings/tokens": m.tokens_title,
  "/settings/tokens/new": m.tokens_form_title,
  "/rejected": m.rejected_title,
  "/feedback": m.feedback_title,
  "/feedback-sent": m.feedback_sent_list,
};

/**
 * The cards a page will draw, by their heights, where its frame is not one card: the settings' person and its groups of
 * rows (two, two, two to three, four and the sign-out), so nothing moves when they come.
 */
const SHAPES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "/settings": ["h-24", "h-28", "h-28", "h-40", "h-52", "h-15"],
};

/** How long the paper waits for the server's answer before it shows that it is waiting. */
const SPINNER_AFTER_MS = 800;

/**
 * The paper and nothing on it, for a person the device does not know (a first visit, or one the device let go): who
 * they are, and so whether any screen is theirs, is the server's to say. Only when the answer takes long a spinner with
 * no name appears, so a wait is not read as a blank page.
 */
function BarePaper() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SPINNER_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background">
      {slow && (
        <Spinner
          aria-hidden
          role="presentation"
          aria-label={undefined}
          className="size-6 text-muted-foreground"
        />
      )}
    </div>
  );
}

/**
 * What stands while the app opens and the person is being read. When the device knows who is signed in (the read of
 * them it holds, or the person it last had signed in: also with no connection) it is the frame of the screen the
 * address names (the growth tab's cards, the header and place of a page), not one frame for every address; the day,
 * the first screen of the app, is the frame of any address that has none of its own. When it does not know, a
 * screen's frame would show a stranger a place that may not be theirs: it is `BarePaper`.
 */
export function AppPending() {
  const router = useRouter();
  const known = knownViewer(useQueryClient()) !== undefined;
  const { pathname, month } = useRouterState({
    select: (state) => {
      const asked = (state.location.search as { m?: unknown }).m;
      return {
        pathname: state.location.pathname,
        month: typeof asked === "string" && isYearMonth(asked) ? asked : monthOf(todayOf()),
      };
    },
  });
  if (!known) return <BarePaper />;
  if (pathname === "/growth")
    return (
      <PendingFrame>
        <GrowthPending month={month} />
      </PendingFrame>
    );
  const title = PAGE_TITLES[pathname.replace(/\/$/, "")];
  if (title !== undefined)
    return (
      <PendingFrame>
        <main aria-busy className="w-full pb-8">
          <AppBar
            title={title()}
            backLabel={m.common_back()}
            onBack={() => router.history.back()}
          />
          <div aria-hidden className="flex flex-col gap-4 px-page pt-4">
            {(SHAPES[pathname.replace(/\/$/, "")] ?? ["h-24"]).map((shape, place) => (
              <Skeleton key={place} className={`${shape} w-full rounded-group`} />
            ))}
          </div>
        </main>
      </PendingFrame>
    );
  if (pathname.replace(/\/$/, "") === "/someday")
    return (
      <PendingFrame>
        <main aria-busy className="flex flex-1 flex-col">
          <AppBar title={m.common_tab_todo()} />
          <div aria-hidden className="flex flex-col gap-3 px-page pt-4">
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-row w-full" />
            ))}
          </div>
        </main>
      </PendingFrame>
    );
  if (pathname === "/calendar") return <AppFrame month={month} />;
  if (pathname === "/album")
    return (
      <PendingFrame>
        <AlbumPending month={month} />
      </PendingFrame>
    );
  const asked = /^\/day\/([^/]+)\/?$/.exec(pathname)?.[1];
  return <DayFrame date={asked !== undefined && isLocalDate(asked) ? asked : todayOf()} />;
}
