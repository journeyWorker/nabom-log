import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { REVIEW_OPENER } from "~/entities/day-record/index.ts";
import type { Entry } from "~/entities/plan-item/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener } from "~/shared/lib/opener-focus.ts";
import { entryIdOf } from "./address.ts";

/** The screens the day opens: a plan's page, the look back, and the routines. */
export function useDayDoors({
  date,
  replaces,
  onOpenEntry,
}: {
  readonly date: LocalDate;
  /** A row is open: another one opened takes its place, so the way back is the day and not the row before. */
  readonly replaces: boolean;
  /** Where a press on a plan goes when the day is not a tab of its own. */
  readonly onOpenEntry: ((entry: Entry) => void) | undefined;
}) {
  const navigate = useNavigate();
  const remember = useRememberOpener();
  /* the page is a screen of its own: the opener is named first, so the focus is back on it when the day is */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    void navigate(replaces ? { ...to, replace: true } : to);
  };
  return {
    openEntry: (entry: Entry): void =>
      onOpenEntry !== undefined
        ? onOpenEntry(entry)
        : open(
            { to: "/day/$date/items/$id", params: { date: entry.on, id: entryIdOf(entry) } },
            entry.key,
          ),
    openReview: (): void => {
      remember(REVIEW_OPENER);
      void navigate({ to: "/day/$date/review", params: { date } });
    },
    manageRoutines: (): void => void navigate({ to: "/routines" }),
    restRoutines: (): void =>
      void navigate({ to: "/routines/rest", search: { routine: undefined } }),
    makeRoutine: (): void => void navigate({ to: "/routines/new" }),
  };
}
