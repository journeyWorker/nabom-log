import { Fade, MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { useMemo, useState } from "react";
import {
  isAhead,
  listedRoutines,
  restableRoutines,
  stripLines,
  type StripLine,
} from "../model/derive.ts";
import { useRoutineActions } from "../model/use-routine-actions.ts";
import { useRoutineData } from "../model/use-routine-data.ts";
import { useScrollEdges } from "../model/use-scroll-edges.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener } from "~/shared/lib/opener-focus.ts";
import { RefusalLines, useRefusalsAt } from "~/shared/outbox/index.ts";
import { IconArrowRight } from "~/shared/ui/art/index.ts";
import { Button, ConfirmDialog, Pressable, Skeleton } from "~/shared/ui/index.ts";
import { RoutineMark } from "./routine-mark.tsx";

/** What names the buttons of the line that open a page, for the focus to come back to when the day is. */
const MAKE_OPENER = "routine-make";
const MANAGE_OPENER = "routine-manage";
const REST_OPENER = "routine-rest";

/** The height of the line, whatever it holds (a circle of 44px and the name under it): what is read comes into a place that is there. */
const LINE = "h-19";

/** The line under the circles of a day that has not come, which says why they take no press. */
const NOTE = "h-5";

/** The width of `루틴 →`, the door to the routines at the head of the line: the circles start after it, read or not (`pl-14`), so nothing moves when they come. */
const DOOR = "w-14";

/** The places of the circles while the routines are read; on a day that has not come, with the room of its note (`h-19` and `h-5`), so the note comes into a place that is there. */
function Placeholders({ ahead }: { readonly ahead: boolean }) {
  return (
    <div
      aria-label={m.common_loading()}
      className={`flex ${ahead ? "h-24" : LINE} items-start gap-1 pl-14`}
    >
      {[0, 1, 2].map((place) => (
        <div key={place} className="flex w-16 flex-col items-center gap-1">
          <Skeleton className="mt-2 size-mark rounded-full" />
          <Skeleton className="h-3 w-10" />
        </div>
      ))}
    </div>
  );
}

function Line({
  date,
  online,
  onManage,
  onRest,
  onMake,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  readonly onManage: () => void;
  readonly onRest: () => void;
  readonly onMake: () => void;
}) {
  const owner = useViewer().data?.id;
  const { data, status, refetch } = useRoutineData(monthOf(date));
  const actions = useRoutineActions();
  const remember = useRememberOpener();
  const reasons = useRefusalsAt(owner, "routine", date);
  const [erasing, setErasing] = useState<string | undefined>(undefined);
  /* a page is a screen of its own: what opened it is named first, so the focus is back on it when the day is */
  const leaveFor = (opener: string, go: () => void): void => {
    remember(opener);
    go();
  };
  const ahead = isAhead(date, todayOf());
  const unread = status === "error" || (status === "pending" && !online);

  const lines = useMemo(() => stripLines(data, date), [data, date]);
  /* a routine with weekdays is the only one that can rest: a line of routines with none has no `루틴 쉬기` */
  const restable = useMemo(() => restableRoutines(data).length > 0, [data]);
  /* what the line holds: the circles and, after them, `루틴 쉬기` (the fade at its end is asked again when either comes or goes) */
  const held = useMemo(() => ({ lines, restable }), [lines, restable]);
  const edges = useScrollEdges<HTMLUListElement>(held);

  /**
   * The circle sticks the routine or takes its sticker off, and asks nothing; a day that has not come has no press. The
   * one sticker that asks is one on a day that is no occurrence (from before D68): it cannot be stuck again.
   */
  const toggle = ({ routine, sticker, offPlan }: StripLine): void => {
    if (sticker === undefined) void actions.stick(routine.id, date);
    else if (offPlan) setErasing(sticker.id);
    else void actions.unstick(sticker.id);
  };

  const body = () => {
    if (unread)
      return (
        <div className={`flex ${LINE} items-center justify-between gap-3`}>
          <p className="min-w-0 flex-1 text-label text-muted-foreground">{m.routine_unread()}</p>
          <Button variant="outline" size="touch" onClick={refetch}>
            {m.day_reload()}
          </Button>
        </div>
      );
    if (status === "pending") return <Placeholders ahead={ahead} />;
    if (listedRoutines(data).length === 0)
      return (
        <div className={`flex ${LINE} items-center`}>
          <Button
            {...openerProps(MAKE_OPENER)}
            variant="secondary"
            size="touch"
            onClick={() => leaveFor(MAKE_OPENER, onMake)}
          >
            {m.routine_make()}
          </Button>
        </div>
      );
    /* a day none of the routines can be stuck on has no `루틴` name and no row of circles, and nothing else stands in its place (C-636, D68) */
    if (lines.length === 0) return null;

    return (
      <div className="flex flex-col">
        <div className={`relative flex ${LINE} items-start`}>
          <Pressable
            {...openerProps(MANAGE_OPENER)}
            onClick={() => leaveFor(MANAGE_OPENER, onManage)}
            className={`flex h-target ${DOOR} shrink-0 items-center gap-0.5 rounded-chip text-label font-bold`}
          >
            {m.routine_section()}
            {/* it opens a screen: the arrow of the lines that do (the settings' rows, D44) */}
            <IconArrowRight size={16} className="shrink-0 text-muted-foreground" />
          </Pressable>
          <ul
            ref={edges.ref}
            onScroll={edges.onScroll}
            style={edges.style}
            className="flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
          >
            <MotionRows>
              {lines.map((line) => (
                <RoutineMark key={line.routine.id} line={line} locked={ahead} onToggle={toggle} />
              ))}
              {/* the last of the line, after the last circle: the circles have all the width, and the end that has more is faded */}
              {restable && (
                <MotionRow key="rest" className="shrink-0">
                  <Button
                    {...openerProps(REST_OPENER)}
                    variant="ghost"
                    size="touch"
                    className="px-3 text-label text-muted-foreground"
                    onClick={() => leaveFor(REST_OPENER, onRest)}
                  >
                    {m.routine_rest_strip()}
                  </Button>
                </MotionRow>
              )}
            </MotionRows>
          </ul>
        </div>
        {ahead && (
          <p className={`${NOTE} text-caption text-muted-foreground`}>{m.routine_ahead_note()}</p>
        )}
        <RefusalLines messages={reasons} />
        <ConfirmDialog
          open={erasing !== undefined}
          onOpenChange={(open) => !open && setErasing(undefined)}
          title={m.routine_offplan_title()}
          detail={m.routine_offplan_detail()}
          actions={[
            {
              label: m.routine_offplan_erase(),
              onClick: () => {
                if (erasing !== undefined) void actions.unstick(erasing);
                setErasing(undefined);
              },
            },
          ]}
          cancelLabel={m.common_cancel()}
        />
      </div>
    );
  };
  const state = unread
    ? "error"
    : status === "pending"
      ? "pending"
      : listedRoutines(data).length === 0
        ? "new"
        : lines.length > 0 && "routines";
  return (
    <Fade face={state} fit>
      {body()}
    </Fade>
  );
}

/**
 * The routines of the day, one line at the head of the band of what has no time: `루틴` (it opens the routines), a
 * circle with its name for each routine that can be stuck on the day (a press sticks it or takes it off; a routine with
 * no weekday is on every day, D68), and `루틴 쉬기` after the last circle when a routine has weekdays to rest. The line is one line
 * as tall as a circle and its name whatever it holds: with more circles than the width has, it scrolls sideways and the
 * end that has more behind it fades, so the list of routines is never a column that takes the screen from the axis. With
 * no routine at all it is `루틴 만들기` alone; a read that cannot be answered is one sentence and `다시 불러오기` in the
 * same place. A day none of the routines can be stuck on has no line of circles and no sentence. A routine that rests on
 * the day is its mark and takes no press; a day that has not come has its circles dashed and unpressed, and a line
 * under them says they can be stuck when the day comes.
 */
export function RoutineStrip({
  date,
  online,
  onManage,
  onRest,
  onMake,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  /** `루틴`: the screen that lists the routines. */
  readonly onManage: () => void;
  /** `쉬기`: the form that rests routines. */
  readonly onRest: () => void;
  /** `루틴 만들기`: the page that adds one. */
  readonly onMake: () => void;
}) {
  return (
    <Line
      key={date}
      date={date}
      online={online}
      onManage={onManage}
      onRest={onRest}
      onMake={onMake}
    />
  );
}
