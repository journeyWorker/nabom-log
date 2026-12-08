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
import type { LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";

/** The small circle of a routine still to do, beside its name in the line. */
const CIRCLE = 14;

/**
 * What the band says once it has gone by over the top of the day's scroll: one line that stays there (`sticky`) with
 * what of it is still to do, named and counted (`남은 일 4개`), as it is in the band: the circle of each routine not yet stuck with its name, then the
 * titles of the plans with no time not yet done, one after the other and cut at the end of the line. When nothing is
 * left it says how much was done instead (`루틴 2/2 · 시간 안 정한 일 1/1`, the counts of the date line, D9: a bonus
 * sticker is in neither). It is drawn as the button it is (the ink of the text, a surface, and the word `보기` at its
 * end: it takes the person to the band and expands nothing; a chevron is for the month and the week only, D44), and
 * takes the scroll back to the band when it is pressed. It stands over the axis at its one height and takes no room of
 * its own, so the day does not move when it comes or goes, or when what it says changes.
 */
export function PassedLine({
  date,
  routines,
  rows,
  onPress,
}: {
  readonly date: LocalDate;
  readonly routines: RoutineDataResult;
  /** The day's plans with no time, but for the bonus stickers. */
  readonly rows: ReadonlyArray<Entry>;
  readonly onPress: () => void;
}) {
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
  /* a routine is its circle and its name together; a plan's title is text of the line, so the line reads as one sentence */
  const left = [
    ...routinesLeft.map(({ routine }) => ({
      key: routine.id,
      part: (
        <span className="inline-flex items-center gap-1 align-middle">
          <RoutineCircle color={routine.color} size={CIRCLE} />
          {routine.name}
        </span>
      ),
    })),
    ...plansLeft.map((entry) => ({ key: entry.key, part: entry.title })),
  ];
  return (
    <div data-slot="passed-line" className="sticky top-0 z-30 h-0">
      <Pressable
        onClick={onPress}
        style={{ height: PASSED_LINE_PX }}
        className="tabular flex w-full items-center justify-between gap-3 rounded-none border-b border-border bg-tile px-margin text-left text-label font-medium text-foreground active:bg-tile-pressed"
      >
        <span className="min-w-0 truncate">
          {left.length > 0
            ? [
                <Fragment key="name">{m.day_fold_left({ count: left.length })}</Fragment>,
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
        <span className="shrink-0 font-bold">{m.day_fold_expand()}</span>
      </Pressable>
    </div>
  );
}
