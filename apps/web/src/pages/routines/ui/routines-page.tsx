import { useNavigate, type NavigateOptions } from "@tanstack/react-router";
import { isPlannedDay, stickerOn } from "@nabom/domain";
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
import { addDays, formatShort, monthOf, todayOf, weekStartOf } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener, useRestoreOpener } from "~/shared/lib/opener-focus.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import {
  BottomSheet,
  Button,
  DrawerTitle,
  ErrorState,
  PageShell,
  Pressable,
  SectionTitle,
  Skeleton,
  showToast,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { ArchivedList } from "./archived-list.tsx";
import { Collapse, MotionRows } from "~/shared/ui/motion/index.ts";
import { RestList } from "./rest-list.tsx";
import { RoutineListRow, type WeekMark } from "./routine-list-row.tsx";

function PlusRow({
  label,
  opener,
  onClick,
}: {
  readonly label: string;
  /** What names the row for the focus to come back to when the page it opens is left. */
  readonly opener: string;
  readonly onClick: () => void;
}) {
  return (
    <Pressable
      {...openerProps(opener)}
      onClick={onClick}
      className="group flex h-row items-center gap-3 self-start rounded-full pr-4 text-body text-primary-text"
    >
      <span className="flex size-target items-center justify-center">
        <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none">
          <IconPlus size={20} />
        </span>
      </span>
      {label}
    </Pressable>
  );
}

/**
 * 루틴: the routines in the person's order, each with this week's stickers (open one to change its name, color and
 * weekdays, rest it or archive it; move it up or down), the rests that are not over, the way to rest, and the archived
 * ones to read; `루틴 추가` is at the head. It is a page of its own (`PageShell`: no tab bar under it, and from 600px a
 * dialog in the middle of the window), opened from the day's line of routines, and its way back goes there. Ending,
 * cancelling or lengthening a rest says so in a toast; only a rest that had not begun can be put back (the contract has
 * no way to reopen one that has begun or to undo a new day to look again), so only that one offers 되돌리기.
 */
export function RoutinesPage() {
  const navigate = useNavigate();
  const today = todayOf();
  const weekStart = weekStartOf(today);
  /* the data of the month of the week's first day holds this month's too: a week that is over two months is read whole */
  const { data, status, refetch } = useRoutineData(monthOf(weekStart));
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
  const week = useMemo(
    () =>
      new Map(
        listed.map((routine) => [
          routine.id,
          Array.from({ length: 7 }, (_, index): WeekMark => {
            const day = addDays(weekStart, index);
            return {
              day,
              planned: isPlannedDay(routine, data.rests, day),
              stuck: stickerOn(data.stickers, routine.id, day) !== undefined,
            };
          }),
        ]),
      ),
    [listed, data, weekStart],
  );

  const move = (index: number, by: -1 | 1): void => {
    const order = listed.map((routine) => routine.id);
    const [moved] = order.splice(index, 1);
    if (moved !== undefined) order.splice(index + by, 0, moved);
    void actions.reorder(order);
  };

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
    <PageShell
      title={m.routine_section()}
      fallback={{ to: "/day" }}
      actions={
        <Button
          {...openerProps("add")}
          variant="ghost"
          size="touch"
          className="px-3 text-label font-bold text-primary-text"
          onClick={() => open({ to: "/routines/new" }, "add")}
        >
          {m.routine_add()}
        </Button>
      }
    >
      {status === "pending" && <Skeleton className="h-24 w-full" />}
      {status === "error" && (
        <ErrorState
          title={m.errors_load_title()}
          detail={m.errors_load_detail()}
          onRetry={refetch}
        />
      )}
      {status === "success" && (
        <>
          {listed.length > 0 && (
            <ul className="flex flex-col">
              <MotionRows>
                {listed.map((routine, index) => (
                  <RoutineListRow
                    key={routine.id}
                    routine={routine}
                    week={week.get(routine.id) ?? []}
                    first={index === 0}
                    last={index === listed.length - 1}
                    onOpen={() =>
                      open({ to: "/routines/$id", params: { id: routine.id } }, routine.id)
                    }
                    onUp={() => move(index, -1)}
                    onDown={() => move(index, 1)}
                  />
                ))}
              </MotionRows>
            </ul>
          )}
          {/* the last rest folds shut with its title: a list that is unmounted with its last row has no fold */}
          <Collapse show={groups.length > 0}>
            <div className="flex flex-col gap-2 pt-4">
              <SectionTitle>{m.routine_rest()}</SectionTitle>
              <RestList groups={groups} today={today} onEnd={endRest} onMore={setAsking} />
            </div>
          </Collapse>
          {listed.length > 0 && (
            <PlusRow
              label={m.routine_rest()}
              opener="rest"
              onClick={() => open({ to: "/routines/rest", search: { routine: undefined } }, "rest")}
            />
          )}
          {archived.length > 0 && <ArchivedList routines={archived} />}
        </>
      )}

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
    </PageShell>
  );
}
