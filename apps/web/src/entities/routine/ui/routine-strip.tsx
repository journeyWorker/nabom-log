import { useMemo, useState } from "react";
import { isAhead, listedRoutines, moreOn, stripLines, type StripLine } from "../model/derive.ts";
import { useBonusMoment } from "../model/use-bonus-moment.ts";
import { useRoutineActions } from "../model/use-routine-actions.ts";
import { useRoutineData } from "../model/use-routine-data.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener } from "~/shared/lib/opener-focus.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { AcornSticker } from "~/shared/ui/art/index.ts";
import { Button, Pressable, Skeleton } from "~/shared/ui/index.ts";
import { BonusMoment } from "./bonus-moment.tsx";
import { MoreSheet } from "./more-sheet.tsx";
import { RoutineMark } from "./routine-mark.tsx";

/** What names the buttons of the line that open a page, for the focus to come back to when the day is. */
const MAKE_OPENER = "routine-make";
const MANAGE_OPENER = "routine-manage";
const REST_OPENER = "routine-rest";

/** The height of the line, whatever it holds (a circle of 44px and the name under it): what is read comes into a place that is there. */
const LINE = "h-19";

/** The places of the circles while the routines are read. */
function Placeholders() {
  return (
    <div aria-label={m.common_loading()} className={`flex ${LINE} items-start gap-1 pl-16`}>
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
  const unsent = useUnsentAt(owner, "routine", date, online);
  const [picking, setPicking] = useState(false);
  /* a page is a screen of its own: what opened it is named first, so the focus is back on it when the day is */
  const leaveFor = (opener: string, go: () => void): void => {
    remember(opener);
    go();
  };
  const ahead = isAhead(date, todayOf());
  const unread = status === "error" || (status === "pending" && !online);

  const lines = useMemo(() => stripLines(data, date), [data, date]);
  const candidates = useMemo(() => moreOn(data, date), [data, date]);
  const acorns = useMemo(
    () => lines.flatMap(({ sticker }) => (sticker?.kind === "more" ? [sticker.id] : [])),
    [lines],
  );
  const moment = useBonusMoment(acorns, status === "success");

  /** The circle sticks the routine or takes its sticker off, and asks nothing; a day that has not come has no press. */
  const toggle = ({ routine, sticker }: StripLine): void => {
    if (sticker !== undefined) void actions.unstick(sticker.id);
    else void actions.stick(routine.id, date);
  };

  if (unread)
    return (
      <div className={`flex ${LINE} items-center justify-between gap-3`}>
        <p className="min-w-0 flex-1 text-label text-muted-foreground">{m.routine_unread()}</p>
        <Button variant="outline" size="touch" onClick={refetch}>
          {m.day_reload()}
        </Button>
      </div>
    );
  if (status === "pending") return <Placeholders />;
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
  /* a day none of the routines is planned on has no `루틴` name and no row of circles (C-636), but the bonus is still there to stick: it is named for what it is (`루틴 더 해냄`) and stands alone, since a `더 해냄` under no `루틴` would say nothing */
  if (lines.length === 0 && (candidates.length === 0 || ahead)) return null;
  const alone = lines.length === 0;

  return (
    <div className="flex flex-col">
      <div className={`relative flex ${LINE} ${alone ? "items-center" : "items-start"}`}>
        {alone && (
          <Pressable
            aria-label={m.routine_more()}
            onClick={() => setPicking(true)}
            className="flex h-target items-center gap-2 rounded-chip pr-3 text-label font-bold"
          >
            <span className="flex size-target items-center justify-center">
              <AcornSticker size={28} />
            </span>
            {m.routine_more_alone()}
          </Pressable>
        )}
        {!alone && (
          <>
            <Pressable
              {...openerProps(MANAGE_OPENER)}
              onClick={() => leaveFor(MANAGE_OPENER, onManage)}
              className="flex h-target shrink-0 items-center rounded-chip pr-1 text-label font-bold"
            >
              {m.routine_section()}
            </Pressable>
            <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
              {lines.map((line) => (
                <RoutineMark key={line.routine.id} line={line} locked={ahead} onToggle={toggle} />
              ))}
              {candidates.length > 0 && !ahead && (
                <li className="shrink-0">
                  <Pressable
                    aria-label={m.routine_more()}
                    onClick={() => setPicking(true)}
                    className="flex w-16 flex-col items-center rounded-chip"
                  >
                    <span className="flex size-target items-center justify-center">
                      <AcornSticker size={28} />
                    </span>
                    <span
                      aria-hidden
                      className="-mt-1 line-clamp-2 w-full px-1 text-center text-caption leading-4 break-words text-muted-foreground"
                    >
                      {m.routine_more_title()}
                    </span>
                  </Pressable>
                </li>
              )}
            </ul>
            {lines.length > 0 && (
              <Button
                {...openerProps(REST_OPENER)}
                variant="ghost"
                size="touch"
                className="-mr-3 shrink-0 px-3 text-label text-muted-foreground"
                onClick={() => leaveFor(REST_OPENER, onRest)}
              >
                {m.routine_rest()}
              </Button>
            )}
          </>
        )}
        <BonusMoment
          show={lines.some((line) => line.sticker !== undefined && line.sticker.id === moment)}
        />
      </div>
      <UnsentMark show={unsent} />
      <RefusalLines messages={reasons} />
      <MoreSheet
        open={picking}
        date={date}
        routines={candidates}
        onClose={() => setPicking(false)}
        onChoose={(routine) => {
          setPicking(false);
          void actions.stick(routine.id, date);
        }}
      />
    </div>
  );
}

/**
 * The routines of the day, one line at the head of the band of what has no time: `루틴` (it opens the routines), a
 * circle with its name for each routine that has an occurrence on the day (a press sticks it or takes it off; past six
 * it is pushed sideways), and `쉬기` at the end. The line is as tall as a circle and its name whatever it holds, so the
 * list of routines is never a column that takes the screen from the axis. With no routine at all it is `루틴 만들기`
 * alone; a read that cannot be answered is one sentence and `다시 불러오기` in the same place. A day with no occurrence
 * has no line of circles and no sentence: when the bonus can still be stuck there it stands alone as `루틴 더 해냄`. A routine that rests on the day is its mark and takes no press.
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
