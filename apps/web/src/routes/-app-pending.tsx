import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { AlbumPending } from "~/pages/album/index.ts";
import { DayPending } from "~/pages/calendar/index.ts";
import { GrowthPending } from "~/pages/growth/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { isLocalDate, isYearMonth, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { knownViewer } from "~/shared/auth/index.ts";
import { AppBar } from "~/shared/ui/index.ts";
import { TodoPending } from "~/pages/someday/index.ts";
import { AppFrame, PendingBody, PendingFrame } from "~/widgets/app-shell/index.ts";

/** The screens that open as a page under a header of their own: what the header says while the app opens, as the screen's own head says it. */
const PAGE_TITLES: Readonly<Record<string, Say>> = {
  "/routines": m.routine_section,
  "/moods": m.record_manage_title,
  "/invites": m.auth_invites,
  "/settings": m.settings_title,
  "/settings/day-start": m.settings_day_start,
  "/settings/weather": m.weather_settings,
  "/settings/weather/region": m.weather_region,
  "/settings/export": m.backup_export_title,
  "/settings/import": m.backup_import_title,
  "/settings/tokens": m.tokens_title,
  "/settings/tokens/new": m.tokens_form_title,
  "/rejected": m.rejected_title,
  "/feedback": m.feedback_title,
  "/feedback-sent": m.feedback_sent_list,
};

/**
 * The paper and nothing on it, for a person the device does not know (a first visit, or one the device let go): who
 * they are, and so whether any screen is theirs, is the server's to say. Only when the answer takes long a spinner with
 * no name appears (`PendingBody`), so a wait is not read as a blank page.
 */
function BarePaper() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PendingBody />
    </div>
  );
}

/**
 * What stands while the app opens and the person is being read. When the device knows who is signed in (the read of
 * them it holds, or the person it last had signed in: also with no connection) it is the frame of the screen the
 * address names (its head and its tabs, the body left empty), not one frame for every address; the day, the first
 * screen of the app, is the frame of any address that has none of its own. When it does not know, a screen's frame
 * would show a stranger a place that may not be theirs: it is `BarePaper`. Which of the two stands is said once, as the
 * app opens: the device that comes to know the person while the server answers (the answer is being taken in) keeps the
 * bare paper until the screen comes, so no frame comes up for a moment in the middle of the wait (C-1).
 */
export function AppPending() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [known] = useState(() => knownViewer(queryClient) !== undefined);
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
        <main aria-busy className="flex w-full flex-1 flex-col">
          <AppBar
            title={title()}
            backLabel={m.common_back()}
            onBack={() => router.history.back()}
          />
          <PendingBody />
        </main>
      </PendingFrame>
    );
  if (pathname.replace(/\/$/, "") === "/someday")
    return (
      <PendingFrame fills>
        <TodoPending />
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
  return (
    <PendingFrame fills>
      <DayPending date={asked !== undefined && isLocalDate(asked) ? asked : todayOf()} />
    </PendingFrame>
  );
}
