import { useEffect, useMemo, useRef, type MouseEvent } from "react";
import {
  AXIS_TOP_ROOM,
  blockBox,
  blockOf,
  DAY_MINUTES,
  hourName,
  layoutDay,
  minuteOfPress,
  NEW_MINUTES,
  SNAP_MINUTES,
  toPx,
  toTime,
  useBlockGesture,
  type Entry,
  type Span,
  type TimeBlock,
} from "~/entities/plan-item/index.ts";
import { RainBands } from "~/features/weather/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock, formatClockRange } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/cx.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { Pressable } from "~/shared/ui/index.ts";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
/** The last end a plan put here has: five minutes before midnight, the last step of the wheel. */
const LAST_END = DAY_MINUTES - 5;
/** The axis opens with this hour at its top, when nothing is put on it. */
const OPENS_AT = 7;

/** Where a press at the half hour of `hour` puts a plan: an hour long, or what is left of the day. */
const slotOf = (hour: number, minute: number): Span => {
  const start = Math.min(hour * 60 + minute, LAST_END - SNAP_MINUTES);
  return { start, end: Math.min(start + NEW_MINUTES, LAST_END) };
};

/** The block of the plan that was put: its title, its time and the handles at its ends, which are dragged to a quarter of an hour. */
function PlacedBlock({
  block,
  col,
  cols,
  preview,
  onPreview,
  onCommit,
}: {
  readonly block: TimeBlock;
  readonly col: number;
  readonly cols: number;
  readonly preview: Span | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onCommit: (span: Span) => Promise<unknown>;
}) {
  const gesture = useBlockGesture({
    span: block,
    selected: true,
    movable: true,
    onSelect: () => undefined,
    onPreview,
    onCommit,
  });
  const span = preview ?? block;
  return (
    <li
      data-slot="placed-block"
      style={blockBox(span.start, span.end, col, cols)}
      {...gesture.body}
      className="pointer-events-auto absolute z-20 flex touch-none flex-col justify-center rounded-surface bg-kind-todo-soft px-3 ring-2 ring-selected-outline"
    >
      <span className="line-clamp-2 text-body font-bold">{block.entry.title}</span>
      <span className="tabular text-caption text-muted-foreground">
        {formatClockRange(toTime(span.start), toTime(span.end))}
      </span>
      {(["start", "end"] as const).map((edge) => (
        <span
          key={edge}
          role="button"
          tabIndex={-1}
          aria-label={(edge === "start" ? m.plan_handle_start : m.plan_handle_end)({
            title: block.entry.title,
          })}
          {...gesture.handle(edge)}
          className={cx(
            "absolute inset-x-0 z-30 flex h-6 touch-none cursor-ns-resize items-center justify-center",
            edge === "start" ? "-top-3" : "-bottom-3",
          )}
        >
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-foreground" />
        </span>
      ))}
    </li>
  );
}

/**
 * The hours of the chosen day for putting a to-do: the plans that are there stand dim, a press on a free place of the
 * hours puts what is held there (30 minutes down from the press, an hour long; where a plan is too: they share the width),
 * and the plan that was put stands out with its handles. While a row is carried over it the hour it would stand in is
 * outlined. `holding` is false when nothing is held: the places are there and are not pressed.
 */
export function PlaceAxis({
  day,
  entries,
  placed,
  preview,
  ghost,
  holding,
  today,
  now,
  onPress,
  onPreview,
  onCommit,
}: {
  readonly day: LocalDate;
  /** The plans on the day. */
  readonly entries: ReadonlyArray<Entry>;
  /** The key of the plan that was put on this day, when there is one: it is the block with the handles. */
  readonly placed: string | undefined;
  readonly preview: Span | undefined;
  readonly ghost: Span | undefined;
  readonly holding: boolean;
  readonly today: boolean;
  /** Minutes since midnight now. */
  readonly now: number;
  readonly onPress: (slot: Span) => void;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onCommit: (span: Span) => Promise<unknown>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const clusters = useMemo(() => {
    const blocks = entries.flatMap((entry) => {
      const block = entry.state === "postponed" ? undefined : blockOf(entry);
      if (block === undefined) return [];
      return [
        block.entry.key === placed && preview !== undefined ? { ...block, ...preview } : block,
      ];
    });
    /* plans that share an hour stand side by side, all of them: `+N` has no room in a place that is pressed */
    return layoutDay(blocks, new Set(layoutDay(blocks).map((cluster) => cluster.key)));
  }, [entries, placed, preview]);
  const first = useMemo(
    () =>
      entries.reduce<number | undefined>((soonest, entry) => {
        const block = entry.key === placed ? blockOf(entry) : undefined;
        return block === undefined ? soonest : Math.min(soonest ?? block.start, block.start);
      }, undefined),
    [entries, placed],
  );

  /* the day opens an hour before the plan that was put, an hour before now (today), or at 7 */
  useEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    const at = first ?? (today ? now : OPENS_AT * 60);
    element.scrollTop = toPx(Math.max(0, at - 60));
    // the scroll is set when the day is chosen, not as the plan or the clock moves
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  const press = (hour: number, event: MouseEvent<HTMLElement>): void =>
    onPress(slotOf(hour, minuteOfPress(event)));

  return (
    <div
      ref={scroller}
      data-slot="day-scroll"
      className="relative h-96 min-h-0 overflow-y-auto overscroll-contain rounded-surface"
    >
      <div
        role="group"
        data-slot="time-axis"
        aria-label={m.plan_place_axis()}
        className="relative"
        style={{ paddingTop: AXIS_TOP_ROOM }}
      >
        {HOURS.map((hour) => (
          <Pressable
            key={hour}
            disabled={!holding}
            aria-label={m.plan_place_slot({ hour: hourName(hour) })}
            onClick={(event) => press(hour, event)}
            className="relative flex h-hour w-full items-start rounded-none border-t border-dashed border-border text-left"
          >
            <span
              aria-hidden
              className="tabular -mt-2.5 w-12 shrink-0 bg-background pl-1 text-caption whitespace-nowrap text-muted-foreground"
            >
              {hourName(hour)}
            </span>
          </Pressable>
        ))}
        <div
          className="pointer-events-none absolute right-0 bottom-0 left-0"
          style={{ top: AXIS_TOP_ROOM }}
        >
          <RainBands date={day} />
          <ul className="absolute inset-y-0 right-page left-14">
            {clusters.flatMap((cluster) =>
              cluster.placed.map(({ block, col, cols }) =>
                block.entry.key === placed ? (
                  <PlacedBlock
                    key={block.entry.key}
                    block={block}
                    col={col}
                    cols={cols}
                    preview={preview}
                    onPreview={onPreview}
                    onCommit={onCommit}
                  />
                ) : (
                  <li
                    key={block.entry.key}
                    data-slot="dim-block"
                    style={blockBox(block.start, block.end, col, cols)}
                    className="absolute z-10 flex flex-col justify-center overflow-hidden rounded-surface bg-tile px-3 opacity-60"
                  >
                    <span className="truncate text-caption font-bold">{block.entry.title}</span>
                  </li>
                ),
              ),
            )}
          </ul>
          {ghost !== undefined && (
            <div className="absolute inset-y-0 right-page left-14">
              <div
                data-slot="drop-ghost"
                style={{ top: toPx(ghost.start) + 2, height: toPx(ghost.end - ghost.start) - 4 }}
                className="absolute inset-x-0 z-30 flex items-start rounded-surface border-2 border-dashed border-selected-outline bg-background/60 px-3 pt-1 text-caption font-bold"
              >
                <span className="tabular">
                  {m.plan_drop_at({ time: formatClock(toTime(ghost.start)) })}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
