import { useEffect, useRef } from "react";
import type { Category } from "~/shared/api/index.ts";
import { useChildren, type Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/cx.ts";
import { openerProps } from "~/shared/lib/opener-focus.ts";
import { InlineField, Pressable } from "~/shared/ui/index.ts";
import { tiltOf } from "~/shared/ui/motion/index.ts";
import { toPx, toTime, type Placed } from "../../model/day-axis.ts";
import { useBlockGesture } from "../../model/use-block-gesture.ts";
import type { Span } from "../../model/time-steps.ts";
import { useJustChanged } from "../../model/use-just-changed.ts";
import { TITLE_MAX } from "../../model/schedule-fields.ts";
import { ToggleMark } from "../row-mark.tsx";

/** The pale face of each kind (visual v4: the colour says the kind, and the words say it too in the plan's page). */
const FACE: Record<Category, string> = {
  todo: "bg-kind-todo-soft",
  appointment: "bg-kind-appointment-soft",
  anniversary: "bg-kind-anniversary-soft",
  important: "bg-kind-important-soft",
  fixed: "bg-kind-fixed-soft",
};

/** A block is 44px tall at least, to be pressed; the 4px between two blocks that stand side by side or one over the other is the tile seam. */
const MIN_PX = 44;
const SEAM = 4;
/** A block shorter than this has its title and its time on one line. */
const ONE_LINE_PX = 56;
/** A block shorter than this has no room for the line of where it was planned: the dotted place says it, and a reader is told. */
const PLAN_LINE_PX = 76;

const geometry = (start: number, end: number, col: number, cols: number) => {
  const height = Math.max(toPx(end) - toPx(start), MIN_PX);
  return {
    top: toPx(start) + SEAM / 2,
    height: height - SEAM,
    left: `calc(${(col / cols) * 100}% + ${col === 0 ? 0 : SEAM / 2}px)`,
    width: `calc(${100 / cols}% - ${cols === 1 ? 0 : SEAM / 2}px)`,
  };
};

/**
 * A plan at a time, drawn from its start to its end on the axis: the circle that makes it 함 or 안함 (the place of the
 * row stays), the title, which opens the plan's page, and its time (with where it is, when it has a place), which opens
 * `시간 맞추기`. The block is at least 44px tall; plans that overlap stand side by side.
 *
 * A plan that is done stands where it really was, and says where it was planned under its time and by a dotted place on
 * the axis. A block held 300ms is chosen: its ends have handles, and the handles and the body are dragged to a quarter of
 * an hour (a plan that is not done changes its plan, one that is done changes its real time).
 */
export function TimeBlock({
  placed,
  selected,
  preview,
  onToggle,
  onOpen,
  onAdjust,
  onSelect,
  onPreview,
  onCommit,
}: {
  readonly placed: Placed;
  readonly selected: boolean;
  /** Where the block is while it is dragged or adjusted, not yet kept. */
  readonly preview: Span | undefined;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onAdjust: (entry: Entry) => void;
  readonly onSelect: (entry: Entry) => void;
  readonly onPreview: (key: string, span: Span | undefined) => void;
  readonly onCommit: (entry: Entry, span: Span) => Promise<unknown>;
}) {
  const { block, col, cols } = placed;
  const { entry } = block;
  const justChanged = useJustChanged(entry.state);
  const kids = useChildren(entry.childKey);
  const span = preview ?? block;
  const place = geometry(span.start, span.end, col, cols);
  const timeId = `time-${entry.key}`;
  /* a plan that has no end is drawn an hour long and says its start only, until its time is given or changed */
  const shows =
    entry.state === "done" && entry.actual !== undefined
      ? { start: entry.actual.start, end: entry.actual.end }
      : entry.when?.kind === "timed"
        ? { start: entry.when.start, end: entry.when.end }
        : { start: toTime(block.start), end: undefined };
  const clock =
    preview === undefined
      ? formatClockRange(shows.start, shows.end)
      : formatClockRange(toTime(preview.start), toTime(preview.end));
  const oneLine = place.height + SEAM < ONE_LINE_PX;
  const planned = block.planned;
  const plannedLine =
    planned === undefined
      ? undefined
      : m.plan_actual_plan({
          time: formatClockRange(toTime(planned.start), toTime(planned.end)),
        });
  /* a plan of a repeat that is not done has no time of its own to change: only the day's occurrence is, once it is done */
  const movable = entry.state === "done" || entry.ref.kind === "item";
  const gesture = useBlockGesture({
    span: block,
    selected,
    movable,
    onSelect: () => onSelect(entry),
    onPreview: (next) => onPreview(entry.key, next),
    onCommit: (next) => onCommit(entry, next),
  });
  const todos =
    kids.items !== undefined && kids.items.length > 0
      ? {
          text: m.plan_todos_count({
            done: kids.items.filter((item) => item.outcome === "done").length,
            total: kids.items.length,
          }),
          label: m.plan_block_todos({
            done: kids.items.filter((item) => item.outcome === "done").length,
            total: kids.items.length,
          }),
        }
      : undefined;
  const timeLine = (
    <>
      <span className="tabular shrink-0">{clock}</span>
      {entry.place !== undefined && (
        <span className="min-w-0 truncate before:content-['_·_']">{entry.place.text}</span>
      )}
    </>
  );
  return (
    <>
      {planned !== undefined && (
        <li
          aria-hidden
          data-slot="planned-place"
          style={geometry(planned.start, planned.end, col, cols)}
          className="pointer-events-none absolute z-0 rounded-surface border-2 border-dashed border-border"
        />
      )}
      <li
        data-slot="time-block"
        data-selected={selected ? "" : undefined}
        style={place}
        {...gesture.body}
        className={cx(
          "pointer-events-auto absolute z-10 flex items-center rounded-surface",
          FACE[entry.category],
          selected && "z-20 touch-none ring-2 ring-selected-outline",
          preview !== undefined && "shadow-raised",
        )}
      >
        <ToggleMark
          entry={entry}
          tilt={tiltOf(entry.key)}
          stick={justChanged && entry.state === "done"}
          onToggle={() => onToggle(entry)}
        />
        <div
          className={cx(
            "flex h-full min-w-0 flex-1 pr-3",
            oneLine ? "items-center gap-2" : "flex-col justify-center",
          )}
        >
          <Pressable
            {...openerProps(entry.key)}
            aria-label={m.day_detail({ title: entry.title })}
            aria-describedby={timeId}
            onClick={() => onOpen(entry)}
            className="flex min-h-0 min-w-0 items-center gap-2 rounded-control text-left"
          >
            <span
              className={cx("min-w-0 font-bold text-body", oneLine ? "truncate" : "line-clamp-2")}
            >
              {entry.title}
            </span>
            {todos !== undefined && (
              <span
                aria-label={todos.label}
                className="tabular shrink-0 text-caption text-muted-foreground"
              >
                {todos.text}
              </span>
            )}
          </Pressable>
          {movable ? (
            <Pressable
              id={timeId}
              aria-label={m.plan_time_open({ title: entry.title })}
              onClick={() => onAdjust(entry)}
              className="flex min-h-0 min-w-0 items-center rounded-control text-left text-caption text-muted-foreground"
            >
              {timeLine}
            </Pressable>
          ) : (
            <span
              id={timeId}
              className="flex min-w-0 items-center text-caption text-muted-foreground"
            >
              {timeLine}
            </span>
          )}
          {plannedLine !== undefined && (
            <span
              className={cx(
                "tabular truncate text-caption text-muted-foreground",
                oneLine && "sr-only",
                !oneLine && place.height < PLAN_LINE_PX && "sr-only",
              )}
            >
              {plannedLine}
            </span>
          )}
        </div>
        {selected && movable && (
          <>
            <span
              role="button"
              tabIndex={-1}
              aria-label={m.plan_handle_start({ title: entry.title })}
              {...gesture.handle("start")}
              className="absolute inset-x-0 -top-3 z-30 flex h-6 touch-none cursor-ns-resize items-center justify-center"
            >
              <span aria-hidden className="h-1.5 w-10 rounded-full bg-foreground" />
            </span>
            <span
              role="button"
              tabIndex={-1}
              aria-label={m.plan_handle_end({ title: entry.title })}
              {...gesture.handle("end")}
              className="absolute inset-x-0 -bottom-3 z-30 flex h-6 touch-none cursor-ns-resize items-center justify-center"
            >
              <span aria-hidden className="h-1.5 w-10 rounded-full bg-foreground" />
            </span>
          </>
        )}
      </li>
    </>
  );
}

/**
 * The block of a plan that does not exist yet: it stands where the press was, an hour long (or as long as the room
 * before the next plan), and it is the field the title is written in. Enter keeps it where it is; leaving it with
 * nothing written, or Esc, takes it away and says nothing. A title written and left is kept, so the soft keyboard going
 * down does not lose it.
 */
export function NewBlock({
  start,
  end,
  title,
  onTitle,
  onKeep,
  onCancel,
}: {
  readonly start: number;
  readonly end: number;
  readonly title: string;
  readonly onTitle: (title: string) => void;
  /** The title was written: keep the plan; resolves whether the device kept it. */
  readonly onKeep: (title: string) => Promise<boolean>;
  readonly onCancel: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const settled = useRef(false);
  const place = geometry(start, end, 0, 1);
  useEffect(() => {
    form.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const keep = (): void => {
    if (settled.current) return;
    const trimmed = title.trim();
    settled.current = true;
    if (trimmed === "") {
      onCancel();
      return;
    }
    void onKeep(trimmed).then((kept) => {
      // a write the device could not keep leaves the block and what was written where they are
      if (!kept) settled.current = false;
    });
  };
  return (
    <form
      ref={form}
      noValidate
      data-slot="new-block"
      style={place}
      onSubmit={(event) => {
        event.preventDefault();
        keep();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || settled.current) return;
        event.stopPropagation();
        settled.current = true;
        onCancel();
      }}
      className="pointer-events-auto absolute z-20 flex scroll-mb-tabbar flex-col justify-center rounded-surface bg-card px-4 ring-2 ring-selected-outline animate-in fade-in-0 zoom-in-96 duration-fast motion-reduce:animate-none"
    >
      <InlineField
        label={m.day_new_block()}
        value={title}
        onValueChange={onTitle}
        onBlur={keep}
        maxLength={TITLE_MAX}
        autoFocus
        enterKeyHint="done"
      />
      <span className="tabular shrink-0 pb-1 text-caption text-muted-foreground">
        {formatClockRange(toTime(start), toTime(end))}
      </span>
    </form>
  );
}
