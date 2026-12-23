import { isPlannedDay } from "@nabom/domain";
import { Fragment } from "react";
import { PASSED_LINE_PX, summarize, type Entry } from "~/entities/plan-item/index.ts";
import {
  foldCounts,
  RoutineCircle,
  routineFoldText,
  stripLines,
  type RoutineDataResult,
} from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { IconPen } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";

/** The small circle of a routine still to do, beside its name in the line. */
const CIRCLE = 14;

/**
 * What the band says once it has gone by over the top of the day's scroll: one line that stays there (`sticky`) with
 * what of it is still to do, named and counted (`시간 안 정한 일 4개 남음`, or `루틴 4개 남음` when it is routines alone), as it is in the band: the circle of each routine not yet stuck with its name, then the
 * titles of the plans with no time not yet done, one after the other and cut at the end of the line. When nothing is
 * left it says how much was done instead (`루틴 2/2 · 시간 안 정한 일 1/1`, the counts of the date line, D9: a bonus
 * sticker is in neither). It is drawn as the button it is (the ink of the text, a surface, and the word `보기` at its
 * end: it takes the person to the band and expands nothing; a chevron is for the month and the week only, D44), and
 * takes the scroll back to the band when it is pressed. It stands over the axis at its one height and takes no room of
 * its own, so the day does not move when it comes or goes, or when what it says changes.
 */
export function PassedLine({
  stands,
  ...props
}: BandLineProps & {
  /** It is a part of the head that is there while another day is read. */
  readonly stands: boolean;
}) {
  return (
    <div data-slot="passed-line" className={cx("sticky top-0 z-30 h-0", stands && "visible")}>
      <div data-day-cover>
        <BandLine {...props} />
      </div>
    </div>
  );
}

/** The band folded to its line, the last of the head of the day. */
export function FoldedLine(props: BandLineProps) {
  return (
    <div data-slot="band-line">
      <Fade face="line" appear>
        <BandLine {...props} />
      </Fade>
    </div>
  );
}

interface BandLineProps {
  readonly date: LocalDate;
  readonly routines: RoutineDataResult;
  /** The day is read. Until then the line holds its place and says nothing of it. */
  readonly known: boolean;
  /** The day's plans with no time, but for the bonus stickers. */
  readonly rows: ReadonlyArray<Entry>;
  /** The day has a memo, which is in the band: a pen says so, as the band that is folded or gone by shows none of it. */
  readonly memo: boolean;
  readonly onPress: () => void;
}

/** The line itself: over the axis once the band has gone by, and under the head of the day while the band is folded to it. */
function BandLine({ date, routines, known, rows, memo, onPress }: BandLineProps) {
  const read = routines.status === "success";
  const routinesLeft = read
    ? stripLines(routines.data, date).filter(
        (line) =>
          line.sticker === undefined && isPlannedDay(line.routine, routines.data.rests, date),
      )
    : [];
  const plansLeft = rows.filter((entry) => entry.state === "open");
  const counted = summarize(rows, []);
  const said = [
    read ? routineFoldText(foldCounts(routines.data, date)) : undefined,
    counted.total > 0
      ? m.day_fold_untimed({ done: counted.done, total: counted.total })
      : undefined,
  ].filter((part) => part !== undefined);
  /* a routine is its circle and its name together, and both a routine's name and a plan's title are text of the line, on its one baseline: the line reads as one sentence */
  const left = [
    ...routinesLeft.map(({ routine }) => ({
      key: routine.id,
      part: (
        <span className="whitespace-nowrap">
          <RoutineCircle
            color={routine.color}
            size={CIRCLE}
            className="mr-1 inline-block align-[-0.15em]"
          />
          {routine.name}
        </span>
      ),
    })),
    ...plansLeft.map((entry) => ({ key: entry.key, part: entry.title })),
  ];
  return (
    <Pressable
      onClick={onPress}
      inert={!known}
      style={{ height: PASSED_LINE_PX }}
      className="tabular flex w-full items-center justify-between gap-3 rounded-none border-b border-border bg-tile px-margin text-left text-label font-medium text-foreground active:bg-tile-pressed"
    >
      <span className="min-w-0 truncate">
        {!known
          ? null
          : left.length > 0
            ? [
                <Fragment key="name">
                  {(plansLeft.length > 0 ? m.day_fold_left : m.day_fold_left_routines)({
                    count: left.length,
                  })}
                </Fragment>,
                ...left.map(({ key, part }) => (
                  <Fragment key={key}>
                    {" · "}
                    {part}
                  </Fragment>
                )),
              ]
            : said.length > 0
              ? said.join(" · ")
              : m.day_fold_empty()}
      </span>{" "}
      {/* the pen's place is there on every day: `보기` and the end of the words are where they are with a memo or without */}
      <span data-slot="memo-mark" className="ml-auto size-4 shrink-0 text-muted-foreground">
        {known && memo && (
          <>
            <IconPen size={16} />
            <span className="sr-only">{m.day_memo_there()}</span>
          </>
        )}
      </span>{" "}
      {/* not to be pressed yet: the words alone are dimmed, as the surface covers what goes by under it */}
      <span
        className={cx(
          "shrink-0 font-bold transition-opacity duration-base motion-reduce:transition-none",
          !known && "opacity-50",
        )}
      >
        {m.day_fold_expand()}
      </span>
    </Pressable>
  );
}
