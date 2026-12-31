import { Fade } from "~/shared/ui/motion/index.ts";
import { useCanGoBack, useNavigate, useRouter, type NavigateOptions } from "@tanstack/react-router";
import { useLineDraft } from "~/shared/outbox/index.ts";
import { NAME_MAX } from "@nabom/domain";
import { Match } from "effect";
import { useMemo, useState } from "react";
import {
  archivedRoutines,
  listedRoutines,
  restGroups,
  useRoutineActions,
  useRoutineData,
  type RestGroup,
} from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { euro } from "~/shared/lib/josa.ts";
import { formatShort, monthOf, todayOf } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { IconArrowRight } from "~/shared/ui/art/index.ts";
import {
  AddLine,
  AppBar,
  BottomSheet,
  DrawerTitle,
  ReadError,
  Item,
  ReorderList,
  SectionTitle,
  Skeleton,
  showToast,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { ArchivedList } from "./archived-list.tsx";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { RestList } from "./rest-list.tsx";
import { RoutineListRow } from "./routine-list-row.tsx";

/**
 * 루틴: the routines in the person's order (open one to change its name, color and weekdays, rest it or archive it;
 * move it up or down), the line to write the next one on at the list's end (D70), the
 * rests that are not over, the way to rest, and the archived ones to read. It is a list to look at, as the emotions are,
 * so the tab bar is under it (from 600px a dialog in the middle of the window); it is opened from the day's line of
 * routines and the settings, and its way back goes there. Ending, cancelling or lengthening a rest says so in a toast;
 * only a rest that had not begun can be put back (the contract has no way to reopen one that has begun or to undo a new
 * day to look again), so only that one offers 되돌리기.
 */
export function RoutinesPage() {
  const navigate = useNavigate();
  const writing = useLineDraft("routines");
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const today = todayOf();
  const { data, status, refetch } = useRoutineData(monthOf(today));
  const actions = useRoutineActions();
  const remember = useRememberOpener();
  useRestoreOpener();
  const [asking, setAsking] = useState<RestGroup | undefined>(undefined);
  /* what it opens is a screen of its own: the opener is named first, so the focus is back on it when this one is */
  const open = (to: NavigateOptions, opener: string): void => {
    remember(opener);
    void navigate(to);
  };

  const listed = useMemo(() => listedRoutines(data), [data]);
  const archived = useMemo(() => archivedRoutines(data), [data]);
  const groups = useMemo(() => restGroups(data, today), [data, today]);

  const endRest = (group: RestGroup): void => {
    const names = group.routines.map((routine) => routine.name).join(", ");
    const coming = group.phase === "coming";
    void actions.endRest(group.restId).then((sent) => {
      if (!sent) return;
      showToast({
        message: (coming ? m.routine_rest_canceled_toast : m.routine_rest_ended_toast)({ names }),
        ...(coming
          ? {
              action: {
                label: m.common_undo(),
                onClick: () =>
                  void actions.rest({
                    routines: group.routines.map((routine) => routine.id),
                    from: group.from,
                    ...(group.to === undefined ? {} : { to: group.to }),
                    ...(group.reviewOn === undefined ? {} : { reviewOn: group.reviewOn }),
                  }),
              },
            }
          : {}),
      });
    });
  };

  const extendRest = (group: RestGroup, date: string): void => {
    const names = group.routines.map((routine) => routine.name).join(", ");
    void actions.extendRest(group.restId, date).then((sent) => {
      if (sent)
        showToast({
          message: m.routine_rest_more_toast({
            names,
            date: formatShort(date),
            ro: euro(formatShort(date)),
          }),
        });
    });
  };

  return (
    <main className="w-full pb-6">
      <AppBar
        title={m.routine_section()}
        backLabel={m.common_back()}
        onBack={() =>
          canGoBack ? router.history.back() : void router.navigate({ to: "/day", replace: true })
        }
      />
      <div data-arrive>
        <Fade face={status} fit className="px-margin pt-4 pb-1 [&>div]:flex [&>div]:flex-col">
          {Match.value(status).pipe(
            Match.when("pending", () => <Skeleton className="h-24 w-full" />),
            Match.when("error", () => <ReadError onRetry={refetch} />),
            Match.when("success", () => (
              <>
                {listed.length > 0 && (
                  <ReorderList
                    items={listed}
                    keyOf={(routine) => routine.id}
                    nameOf={(routine) => routine.name}
                    onReorder={(order) => actions.reorder(order)}
                    rowClassName="border-b border-border"
                  >
                    {(routine) => (
                      <RoutineListRow
                        routine={routine}
                        onOpen={() =>
                          open({ to: "/routines/$id", params: { id: routine.id } }, routine.id)
                        }
                      />
                    )}
                  </ReorderList>
                )}
                {/* the list's last line: a name typed there opens the form that adds the routine with it (D70) */}
                {/* the line under the list's last line is the list's, straight to its ends (the line's own face is rounded for its focus) */}
                <ul className="border-b border-border">
                  <AddLine
                    label={m.someday_routine_line()}
                    draft={writing}
                    rows={listed.length}
                    maxLength={NAME_MAX}
                    onAdd={(name) => {
                      open({ to: "/routines/new", search: { name } }, "add");
                      return true;
                    }}
                  />
                </ul>
                {/* the last rest folds shut with its title: a list that is unmounted with its last row has no fold */}
                <Collapse show={groups.length > 0}>
                  <div className="flex flex-col gap-2 pt-4">
                    <SectionTitle>{m.routine_rest()}</SectionTitle>
                    <RestList groups={groups} today={today} onEnd={endRest} onMore={setAsking} />
                  </div>
                </Collapse>
                {/* the way to the form that rests routines: a line that opens a screen, with the arrow of the settings' lines (D44), not a `+` (it adds to no list here) */}
                {listed.length > 0 && (
                  <Item
                    {...openerProps("rest")}
                    onClick={() =>
                      open({ to: "/routines/rest", search: { routine: undefined } }, "rest")
                    }
                    title={m.routine_rest()}
                    actions={<IconArrowRight size={20} className="shrink-0" />}
                    className="mt-2"
                  />
                )}
                {archived.length > 0 && <ArchivedList routines={archived} />}
              </>
            )),
            Match.exhaustive,
          )}
        </Fade>
      </div>

      <BottomSheet
        open={asking !== undefined}
        onOpenChange={(next) => !next && setAsking(undefined)}
      >
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{m.routine_rest_more_title()}</DrawerTitle>
          <DayCalendar
            mode="day"
            min={today}
            onSelect={(date) => {
              if (asking !== undefined) extendRest(asking, date);
              setAsking(undefined);
            }}
          />
        </div>
      </BottomSheet>
    </main>
  );
}
