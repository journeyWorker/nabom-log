import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { addDays, formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { AXIS_TOP_ROOM, axisEnd, axisHours, hourName, toPx } from "../model/day-axis.ts";
import type { Span } from "../model/time-steps.ts";

/** Half the height of the label of now (`h-5`, 20px): how far it covers above and below the line. */
const PILL_HALF_PX = 10;

/**
 * The line of now across today's axis, behind the blocks, from the hours' column on: the names of the hours are never
 * under it. Its label, `지금`, is at the right end of the line and over the blocks, so it is seen when a plan is going on;
 * it takes no press. Both stand on the same centre: the minute of now. Where an outline of a place stands over the label
 * (`under`), the label is taken down for as long: it is not seen through the outline, and the line stays.
 */
function NowLine({ at, under }: { readonly at: number; readonly under: boolean }) {
  return (
    <>
      <div
        aria-hidden
        data-slot="now-line"
        style={{ top: toPx(at) }}
        className="pointer-events-none absolute inset-x-0 z-0 flex h-0 items-center pl-12"
      >
        <span className="h-0.5 flex-1 bg-primary" />
      </div>
      <div
        aria-hidden
        data-slot="now-pill"
        style={{ top: toPx(at) }}
        className={cx(
          "pointer-events-none absolute inset-x-0 z-20 flex h-0 items-center justify-end pr-1 transition-opacity duration-75 motion-reduce:transition-none",
          under && "opacity-0",
        )}
      >
        <span className="tabular flex h-5 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-caption font-bold text-primary-foreground">
          {m.day_now()}
        </span>
      </div>
    </>
  );
}

/**
 * The hours of one day, from the hour the person's day begins at (D65) to the same hour of the next morning: each hour a
 * place to press (its soft band, its name at the left), the name of the next day on the midnight line when the day does
 * not begin at midnight, the line of now on today, and the name of the hour the axis ends at under its last band. It is
 * the one axis of a day wherever hours are pressed (the day tab, `날짜에 놓기`, `일정 적기`): what is drawn on it (the
 * blocks, the outline of a carried row, the rain) is the screen's, laid over the hours in `children`.
 */
export function HourAxis({
  date,
  label,
  slotLabel,
  now,
  outline,
  hint,
  disabled = false,
  faded = false,
  rain,
  onPress,
  onKeyDown,
  onOver,
  children,
}: {
  /** The day the axis is of: the name of the next day on its midnight line follows it. */
  readonly date: LocalDate;
  /** The axis's name for a reader. */
  readonly label: string;
  /** The name of the place of `hour` for a reader (`오후 2시, 비어 있음, 일정 넣기`). */
  readonly slotLabel: (hour: string) => string;
  /** Minutes since midnight when the day is today: the line of now is drawn. */
  readonly now?: number | undefined;
  /** Where an outline stands on the hours (a place a row would be put): the label of now is taken down while it is under that outline. */
  readonly outline?: Span | undefined;
  /** The hour whose place says, faintly, what a press does (`+ 일정 넣기`); none says it. */
  readonly hint?: number | undefined;
  /** The places take no press. */
  readonly disabled?: boolean;
  /** With `disabled`: the places are faded, because something is missing before one can be pressed (a title). */
  readonly faded?: boolean;
  /** The strip of the hours with rain or snow, under everything else that is laid on the hours. */
  readonly rain?: ReactNode;
  readonly onPress: (hour: number, event: MouseEvent<HTMLElement>) => void;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  /** The hour the pointer or the focus is on (`undefined`: none): the screen outlines where a press there would put what is in hand. */
  readonly onOver?: ((hour: number | undefined) => void) | undefined;
  /** What stands on the hours: placed from the first hour's line (`toPx`). */
  readonly children?: ReactNode;
}) {
  return (
    <div
      role="group"
      data-slot="time-axis"
      aria-label={label}
      className="relative"
      style={{ paddingTop: AXIS_TOP_ROOM }}
      onKeyDown={onKeyDown}
    >
      {axisHours().map((hour) => (
        <Pressable
          key={hour}
          aria-label={slotLabel(hourName(hour))}
          disabled={disabled}
          onClick={(event) => onPress(hour, event)}
          onPointerEnter={() => onOver?.(hour)}
          onPointerLeave={() => onOver?.(undefined)}
          onFocus={() => onOver?.(hour)}
          onBlur={() => onOver?.(undefined)}
          className={cx(
            "group relative flex h-hour w-full items-start rounded-none text-left",
            disabled && faded && "opacity-50",
          )}
        >
          {/* the hour's soft band, drawn inside the hour (2px off its top and bottom): the hour keeps its 56px, so no place and no px of the axis moves */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0.5 right-margin left-14 rounded-control bg-tile transition-colors duration-instant group-active:bg-tile-pressed motion-reduce:transition-none"
          />
          <span
            aria-hidden
            className="tabular mt-1 w-12 shrink-0 pl-1 text-caption font-medium whitespace-nowrap text-muted-foreground"
          >
            {hourName(hour)}
          </span>
          {/* the one faint place that says what a press here does */}
          <span
            aria-hidden
            className={cx(
              "pointer-events-none absolute inset-y-0.5 right-margin left-14 flex items-center justify-center gap-1 rounded-control text-label text-muted-foreground transition-opacity duration-75 motion-reduce:transition-none",
              hour === hint ? "opacity-100" : "opacity-0",
            )}
          >
            <IconPlus size={20} />
            {hour === hint && m.day_slot_hint()}
          </span>
          {/* the name of the next day stands at the left, on the midnight line, over the line of now (`z-10`) and never under the pill of now, which is at the right end */}
          {hour >= 24 && hour % 24 === 0 && (
            <span
              aria-hidden
              data-slot="day-turn"
              className="pointer-events-none absolute top-0 left-14 z-10 tabular-nums -translate-y-1/2 rounded-chip bg-background px-2 text-caption font-medium text-muted-foreground"
            >
              {formatShortWeekday(addDays(date, 1))}
            </span>
          )}
        </Pressable>
      ))}
      <div
        className="pointer-events-none absolute right-0 bottom-0 left-0"
        style={{ top: AXIS_TOP_ROOM }}
      >
        {rain}
        {now !== undefined && (
          <NowLine
            at={now}
            under={
              outline !== undefined &&
              toPx(outline.start) + 2 < toPx(now) + PILL_HALF_PX &&
              toPx(now) - PILL_HALF_PX < toPx(outline.end) - 2
            }
          />
        )}
        {children}
        {/* the end of the day: the name of the hour the next day begins at, at the foot of the last band */}
        <div aria-hidden data-slot="axis-end" className="absolute inset-x-0 top-full">
          <span className="tabular -mt-5 block w-12 pl-1 text-caption font-medium whitespace-nowrap text-muted-foreground">
            {hourName(axisEnd() / 60)}
          </span>
        </div>
      </div>
    </div>
  );
}
