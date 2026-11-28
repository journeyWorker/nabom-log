import { useId, useMemo, useState, type ReactNode } from "react";
import { dayLines, isAhead, listedRoutines, moreOn, type DayLine } from "../model/derive.ts";
import { useRoutineActions } from "../model/use-routine-actions.ts";
import { useRoutineData } from "../model/use-routine-data.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { openerProps, useRememberOpener } from "~/shared/lib/opener-focus.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { AcornSticker, IconPlus } from "~/shared/ui/art/index.ts";
import { Button, Pressable, SectionTitle, Skeleton } from "~/shared/ui/index.ts";
import { useBonusMoment } from "../model/use-bonus-moment.ts";
import { MoreSheet } from "./more-sheet.tsx";
import { RoutineRow } from "./routine-row.tsx";

function ActionRow({
  icon,
  label,
  opener,
  onClick,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly opener?: string;
  readonly onClick: () => void;
}) {
  return (
    <Pressable
      {...(opener === undefined ? {} : openerProps(opener))}
      onClick={onClick}
      className="group flex h-row items-center gap-3 self-start rounded-full pr-4 text-body text-primary-text"
    >
      <span className="flex size-target items-center justify-center">{icon}</span>
      {label}
    </Pressable>
  );
}

/** The places of the lines while the routines are read, the height they will have: two lines (48px and their rule) and the two rows of 더 해냄 붙이기 and 루틴 추가. */
function RowSkeletons() {
  return (
    <div aria-label={m.common_loading()} className="flex flex-col">
      {[0, 1].map((row) => (
        <div key={row} className="flex h-12.25 items-center gap-3 border-b border-border">
          <Skeleton className="size-mark rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      ))}
      {[0, 1].map((row) => (
        <div key={`action-${row}`} className="flex h-row items-center gap-3">
          <Skeleton className="size-mark rounded-full" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

/** What names the buttons of the section that open a page, for the focus to come back to (a routine's line is named by its id). */
const ADD_OPENER = "routine-add";
const MANAGE_OPENER = "routine-manage";

function Section({
  date,
  online,
  onManage,
  onOpen,
  onAdd,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  readonly onManage: () => void;
  readonly onOpen: (routineId: string) => void;
  readonly onAdd: () => void;
}) {
  const headingId = useId();
  const owner = useViewer().data?.id;
  const { data, status } = useRoutineData(monthOf(date));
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
  /* a read that cannot be answered is said once, at the foot of the page: here the place is left empty */
  const unread = status === "error" || (status === "pending" && !online);

  const lines = useMemo(() => dayLines(data, date), [data, date]);
  const candidates = useMemo(() => moreOn(data, date), [data, date]);
  const acorns = useMemo(
    () => lines.flatMap(({ sticker }) => (sticker?.kind === "more" ? [sticker.id] : [])),
    [lines],
  );
  const moment = useBonusMoment(acorns, status === "success");

  /** The circle sticks the routine or takes its sticker off, and asks nothing; a day that has not come has no press. */
  const toggle = ({ routine, sticker }: DayLine): void => {
    if (sticker !== undefined) void actions.unstick(sticker.id);
    else void actions.stick(routine.id, date);
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col pt-1">
      <div className="flex items-center justify-between gap-3 pb-2">
        <SectionTitle id={headingId}>{m.routine_section()}</SectionTitle>
        <UnsentMark show={unsent} />
        {!unread && (
          <Button
            {...openerProps(MANAGE_OPENER)}
            variant="ghost"
            size="touch"
            className="-mr-3 px-3 text-label text-muted-foreground"
            onClick={() => leaveFor(MANAGE_OPENER, onManage)}
          >
            {m.routine_manage()}
          </Button>
        )}
      </div>
      {status === "pending" && !unread && <RowSkeletons />}
      {status === "success" && (
        <>
          {lines.length > 0 && (
            <ul className="flex flex-col">
              {lines.map((line) => (
                <RoutineRow
                  key={line.routine.id}
                  line={line}
                  locked={ahead}
                  moment={line.sticker !== undefined && line.sticker.id === moment}
                  onToggle={toggle}
                  onOpen={({ routine }) => leaveFor(routine.id, () => onOpen(routine.id))}
                />
              ))}
            </ul>
          )}
          <RefusalLines messages={reasons} />
          {candidates.length > 0 && !ahead && (
            <Button
              variant="secondary"
              size="touch"
              className="mt-2 self-start"
              onClick={() => setPicking(true)}
            >
              <AcornSticker size={24} />
              {m.routine_more()}
            </Button>
          )}
          {listedRoutines(data).length === 0 && (
            <ActionRow
              opener={ADD_OPENER}
              icon={
                <span className="flex size-mark items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform duration-75 ease-out group-active:scale-92 motion-reduce:transition-none">
                  <IconPlus size={20} />
                </span>
              }
              label={m.routine_add()}
              onClick={() => leaveFor(ADD_OPENER, onAdd)}
            />
          )}
        </>
      )}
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
    </section>
  );
}

/**
 * The 루틴 section of a day's page: a line for each routine that has an occurrence on the day, in the grammar of the
 * schedule's lines (the circle is a dotted place that a tap turns into a sticker and another tap takes off; the name
 * and the `>` open the routine to change), `루틴 관리` beside the title, and at the bottom 더 해냄 붙이기 (when some
 * routine has no occurrence that day) and, while the account has no routine at all, 루틴 추가 (with one, it is added from
 * 루틴 관리). A day with no occurrence has no line and no sentence. A day that has
 * not come shows the dotted places and takes no sticker, and says nothing more (the date says why). While a write waits
 * with no connection the head's line says so, in a place it holds all the time: nothing under it moves. A routine is changed and added
 * on pages of their own: the section names the line or the button that opened one, so the focus is back on it when
 * the day is.
 */
export function RoutineSection({
  date,
  online,
  onManage,
  onOpen,
  onAdd,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  /** `루틴 관리`: the page that lists the routines. */
  readonly onManage: () => void;
  /** A routine's name: the page that changes it. */
  readonly onOpen: (routineId: string) => void;
  /** `루틴 추가`: the page that adds one. */
  readonly onAdd: () => void;
}) {
  return (
    <Section
      key={date}
      date={date}
      online={online}
      onManage={onManage}
      onOpen={onOpen}
      onAdd={onAdd}
    />
  );
}
