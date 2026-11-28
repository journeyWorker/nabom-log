import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  bonusOn,
  countedOn,
  datedEntries,
  groupsOf,
  rowsOn,
  summarize,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import {
  Button,
  ErrorState,
  AppBar,
  SectionTitle,
  Skeleton,
  useStaleMark,
} from "~/shared/ui/index.ts";
import { Follow, MotionRow } from "~/shared/ui/motion/index.ts";
import { entryIdOf } from "../model/address.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { useHolidays } from "../model/use-holidays.ts";
import { DayAddLine } from "./day-add-line.tsx";
import { PlanRow } from "./plan-row.tsx";
import { DaySummaryLine } from "./day-summary.tsx";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { RoutineSection, useRoutineData } from "~/entities/routine/index.ts";
import { DayMood, PhotoDiary, useDayRecordFailure } from "~/entities/day-record/index.ts";

/** The places of the rows while the day is read: rows of 48px and their rule, and the row of `일정 추가` that follows them. */
function RowSkeletons() {
  return (
    <div aria-label={m.common_loading()} className="flex flex-col">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex h-12.25 items-center gap-3 border-b border-border">
          <Skeleton className="size-mark rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      ))}
      <div className="flex h-row items-center gap-3">
        <Skeleton className="size-mark rounded-full" />
        <Skeleton className="h-4 w-24" />
      </div>
    </div>
  );
}

/** The slide of the lines around one that was added is 200ms (D40); the slide of a line that went to its new time is 250ms. */
const ADDED_SLIDE = 0.2;
const MOVED_SLIDE = 0.25;

/**
 * How long the lines slide when they change places: a line that came or went (the set of lines is not the one drawn
 * before) slides the others in 200ms, and lines that are the same lines in another order (one went to its new time)
 * in 250ms. It is read in render from the lines drawn before, the way a sticker knows it was just changed.
 */
function useSlideLength(lines: ReadonlyArray<Entry>): number {
  const keys = lines.map((entry) => entry.key).join("\u0000");
  const [seen, setSeen] = useState(keys);
  const [slides, setSlides] = useState(ADDED_SLIDE);
  if (seen !== keys) {
    setSeen(keys);
    const before = seen.split("\u0000").toSorted().join("\u0000");
    const now = keys.split("\u0000").toSorted().join("\u0000");
    setSlides(before === now ? MOVED_SLIDE : ADDED_SLIDE);
  }
  return slides;
}

/**
 * The day tab: the schedule of one day, and everything that can be done to a row of it. The tab opens at today; a day
 * that is chosen on the calendar opens here too, so a day is the same screen from wherever it is reached.
 */
export function DayPage({ date }: { readonly date: LocalDate }) {
  const online = useOnline();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "schedule", date);
  const unsent = useUnsentAt(owner, "schedule", date, online);
  const record = useDayRecordFailure(date, online);
  const routines = useRoutineData(monthOf(date));
  const holiday = useHolidays(monthOf(date)).byDay.get(date);
  const { result, lastSeen, unreachable, refetch } = useDayPlan(date, online);
  useStaleMark((lastSeen || !online) && result.status === "success");
  /* every read of the page that cannot be answered is said once, at its foot: the sections leave their places empty */
  const routinesUnread = routines.status === "error" || (routines.status === "pending" && !online);
  const failed = unreachable || record.failed || routinesUnread;
  /* when nothing of the day can be read the titles would stand over empty places: the header and the one error are all there is */
  const nothingRead = unreachable && record.failed && routinesUnread;
  const actions = useScheduleActions();
  const navigate = useNavigate();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [deferKey, setDeferKey] = useState<string | undefined>(undefined);

  const all = useMemo(() => datedEntries(result.snapshot), [result.snapshot]);
  /* a plan over several days is a row on each of its days, and counts on its last */
  const rows = useMemo(() => rowsOn(all, date), [all, date]);
  const bonus = useMemo(() => bonusOn(all, date), [all, date]);
  const summary = summarize(countedOn(rows, date), bonus);
  const lines = useMemo(
    () => [...rows, ...bonus.filter((entry) => !rows.includes(entry))],
    [rows, bonus],
  );
  const groups = useMemo(() => groupsOf(lines), [lines]);
  const slides = useSlideLength(lines);
  const deferred = [...lines].find((entry) => entry.key === deferKey);

  const toggle = (entry: Entry): void => void actions.toggle(entry);
  /* the page is a screen of its own: the opener is named first, so the focus is back on it when the day is */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    void navigate(to);
  };

  const today = todayOf();
  return (
    <section aria-label={formatFullDate(date)} className="flex flex-1 flex-col">
      <AppBar
        title={formatFullDate(date)}
        actions={
          date === today ? undefined : (
            <Button
              variant="ghost"
              size="touch"
              className="min-w-target px-2"
              onClick={() => void navigate({ to: "/day", replace: true })}
            >
              {m.common_today()}
            </Button>
          )
        }
      />
      <div className="flex flex-col px-page pt-4">
        {!nothingRead && (
          <>
            {/* the day's holiday name has its line from the first frame (empty on a day that is none), so the read of the holidays moves nothing */}
            <p
              data-slot="holiday-name"
              className="h-5 truncate text-label font-medium text-holiday"
            >
              {holiday}
            </p>
            <div className="flex items-baseline justify-between gap-3 pb-2">
              <SectionTitle>{m.day_section_schedule()}</SectionTitle>
              {result.status === "success" && lines.length > 0 && (
                <DaySummaryLine summary={summary} />
              )}
            </div>
            {result.status === "pending" && !unreachable && <RowSkeletons />}
            {result.status === "success" && (
              <>
                <ul className="flex flex-col">
                  {groups.flatMap((group) => [
                    group.head === undefined ? null : (
                      <MotionRow
                        key={`head:${group.head}`}
                        slides={slides}
                        className="tabular border-b border-border pt-3 pb-1 text-label font-medium text-muted-foreground"
                      >
                        {group.head}
                      </MotionRow>
                    ),
                    ...group.rows.map((entry) => (
                      <PlanRow
                        key={entry.key}
                        entry={entry}
                        slides={slides}
                        bonus={bonus.includes(entry) && entry.lastOn !== date}
                        onToggle={toggle}
                        onOpen={(target) =>
                          open(
                            {
                              to: "/day/$date/items/$id",
                              params: { date: target.on, id: entryIdOf(target) },
                            },
                            target.key,
                          )
                        }
                        onDefer={(target) => setDeferKey(target.key)}
                      />
                    )),
                  ])}
                </ul>
              </>
            )}
            {/* what stands under the list is carried down when a line is added (D40): the line that adds, and the sections below it */}
            <Follow slides={slides}>
              {result.status === "success" && (
                <>
                  {/* the add line holds the place of what is said of the writes waiting: it has room for the words, and says them without a height of its own */}
                  <DayAddLine
                    date={date}
                    rows={lines.length}
                    onMore={() => open({ to: "/day/$date/new", params: { date } }, "add")}
                  />
                  {/* the place of what is said of the writes waiting is held under the line: saying it moves nothing */}
                  <div className="flex h-5">
                    <UnsentMark show={unsent} />
                  </div>
                  <RefusalLines messages={reasons} />
                </>
              )}
              <DayMood
                date={date}
                online={online}
                onManage={() => void navigate({ to: "/moods" })}
              />
              <RoutineSection
                date={date}
                online={online}
                onManage={() => void navigate({ to: "/routines" })}
                onOpen={(id) => void navigate({ to: "/routines/$id", params: { id } })}
                onAdd={() => void navigate({ to: "/routines/new" })}
              />
              <PhotoDiary date={date} online={online} />
            </Follow>
          </>
        )}
        {failed && (
          <ErrorState
            title={m.errors_load_title()}
            detail={m.errors_load_detail()}
            onRetry={() => {
              if (unreachable) refetch();
              record.retry();
              if (routinesUnread) routines.refetch();
            }}
          />
        )}
      </div>
      <DeferSheet
        target={deferred === undefined ? undefined : { title: deferred.title, on: deferred.on }}
        onClose={() => setDeferKey(undefined)}
        onChoose={(to) => {
          setDeferKey(undefined);
          if (deferred !== undefined) void actions.postpone(deferred, to);
        }}
      />
    </section>
  );
}
