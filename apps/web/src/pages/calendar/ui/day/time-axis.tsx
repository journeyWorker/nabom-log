import { useMemo, useState, type MouseEvent } from "react";
import type { Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock } from "~/shared/lib/clock.ts";
import { cx } from "~/shared/lib/cx.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import {
  AXIS_TOP_ROOM,
  layoutDay,
  newSlot,
  toPx,
  toTime,
  type TimeBlock as Block,
} from "../../model/day-axis.ts";
import type { Span } from "../../model/time-steps.ts";
import { NewBlock, TimeBlock } from "./time-block.tsx";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** An hour's label is left out where the line of now is this near (px): the `지금` label stands there. */
const LABEL_CLEAR = 22;

const hourName = (hour: number): string =>
  m.day_hour({
    meridiem: (hour >= 12 ? m.time_pm : m.time_am)(),
    hour: hour % 12 === 0 ? 12 : hour % 12,
  });

/** The minute a press at `clientY` is at inside the hour button: 0 or 30 (a press that has no place, a key, is the hour). */
const minuteOfPress = (event: MouseEvent<HTMLElement>): number => {
  const box = event.currentTarget.getBoundingClientRect();
  if (event.detail === 0 || box.height === 0) return 0;
  return event.clientY - box.top >= box.height / 2 ? 30 : 0;
};

/** The line of now across today's axis, behind the blocks, with its label in the column of the hours so no block is over it. */
function NowLine({ at }: { readonly at: number }) {
  return (
    <div
      aria-hidden
      data-slot="now-line"
      style={{ top: toPx(at) }}
      className="pointer-events-none absolute inset-x-0 z-0 flex items-center"
    >
      <span className="tabular flex h-5 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-caption font-bold text-primary-foreground">
        {m.day_now()}
      </span>
      <span className="h-0.5 flex-1 bg-primary" />
    </div>
  );
}

/**
 * The hours of the day, 0 to 24, with a dotted line at each, a place to press in each (`오후 2시, 비어 있음, 일정 넣기`), the
 * plans as blocks from their start to their end, the line of now on today, and, where a press was, the block of a new plan
 * that is the field its title is written in (D48: nothing floats in the middle of the screen). A press on a free place
 * begins the block at the half hour before it; a title and Enter keep it there.
 */
export function TimeAxis({
  blocks,
  now,
  adjusting,
  held,
  ghost,
  onToggle,
  onOpen,
  onAdjust,
  onCommit,
  onPlace,
  onCreate,
}: {
  readonly blocks: ReadonlyArray<Block>;
  /** Minutes since midnight when the day is today: the line of now is drawn; `undefined` for any other day. */
  readonly now: number | undefined;
  /** The block whose time is being set in `시간 맞추기`: it stands where the buttons have put it, not yet kept. */
  readonly adjusting: { readonly key: string; readonly span: Span } | undefined;
  /** A to-do is in hand: a press on a free place puts it there. */
  readonly held: boolean;
  /** Where a row that is dragged over the axis would land: its outline. */
  readonly ghost: Span | undefined;
  readonly onToggle: (entry: Entry) => void;
  readonly onOpen: (entry: Entry) => void;
  readonly onAdjust: (entry: Entry) => void;
  /** A block was dragged: the new time (a plan that is done changes its real time). */
  readonly onCommit: (entry: Entry, span: Span) => Promise<unknown>;
  readonly onPlace: (slot: Span) => void;
  /** Keeps a new plan at a time: resolves whether the device kept it. */
  readonly onCreate: (input: {
    readonly title: string;
    readonly start: string;
    readonly end: string;
  }) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<{ start: number; end: number; title: string } | undefined>();
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [dragging, setDragging] = useState<{ key: string; span: Span } | undefined>(undefined);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const clusters = useMemo(() => layoutDay(blocks, opened), [blocks, opened]);

  const press = (hour: number, event: MouseEvent<HTMLElement>): void => {
    const slot = newSlot(hour * 60 + minuteOfPress(event), blocks);
    /* a to-do in hand is put on the free place that is pressed; a block that was chosen is let go by a press elsewhere */
    if (held) onPlace(slot);
    else if (selected !== undefined) setSelected(undefined);
    else setDraft({ ...slot, title: "" });
  };
  const toggleOpened = (key: string): void =>
    setOpened((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <div
      role="group"
      data-slot="time-axis"
      aria-label={m.day_axis()}
      className="relative"
      style={{ paddingTop: AXIS_TOP_ROOM }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && selected !== undefined) setSelected(undefined);
      }}
    >
      {HOURS.map((hour) => {
        const near = now !== undefined && Math.abs(toPx(now) - toPx(hour * 60)) < LABEL_CLEAR;
        return (
          <Pressable
            key={hour}
            aria-label={m.day_slot({ hour: hourName(hour) })}
            onClick={(event) => press(hour, event)}
            className="group relative flex h-hour w-full items-start rounded-none border-t border-dashed border-border text-left"
          >
            <span
              aria-hidden
              className={cx(
                "tabular -mt-2.5 w-12 shrink-0 bg-background pl-1 text-caption whitespace-nowrap text-muted-foreground",
                near && "invisible",
              )}
            >
              {hourName(hour)}
            </span>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-px right-page left-14 flex items-center justify-center rounded-surface text-muted-foreground opacity-0 transition-opacity duration-75 group-active:bg-tile group-active:opacity-100 motion-reduce:transition-none"
            >
              <IconPlus size={20} />
            </span>
          </Pressable>
        );
      })}
      <div
        className="pointer-events-none absolute right-0 bottom-0 left-0"
        style={{ top: AXIS_TOP_ROOM }}
      >
        {now !== undefined && <NowLine at={now} />}
        <ul className="absolute inset-y-0 right-page left-14">
          {clusters.flatMap((cluster) =>
            cluster.placed.map((placed) => {
              const { key } = placed.block.entry;
              return (
                <TimeBlock
                  key={key}
                  placed={placed}
                  selected={selected === key}
                  preview={
                    dragging?.key === key
                      ? dragging.span
                      : adjusting?.key === key
                        ? adjusting.span
                        : undefined
                  }
                  onToggle={onToggle}
                  onOpen={onOpen}
                  onAdjust={onAdjust}
                  onSelect={(entry) => setSelected(entry.key)}
                  onPreview={(at, span) =>
                    setDragging(span === undefined ? undefined : { key: at, span })
                  }
                  onCommit={onCommit}
                />
              );
            }),
          )}
        </ul>
        {clusters
          .filter((cluster) => cluster.hidden.length > 0 || opened.has(cluster.key))
          .map((cluster) => (
            <Pressable
              key={`more:${cluster.key}`}
              aria-label={
                opened.has(cluster.key)
                  ? m.common_fold()
                  : m.day_more_overlap({ count: cluster.hidden.length })
              }
              aria-expanded={opened.has(cluster.key)}
              onClick={() => toggleOpened(cluster.key)}
              style={{ top: toPx(cluster.top) - 4 }}
              className="pointer-events-auto absolute right-1 z-20 flex h-7 min-w-7 items-center justify-center rounded-full bg-foreground px-2 text-caption font-bold text-background"
            >
              {opened.has(cluster.key) ? m.common_fold() : `+${cluster.hidden.length}`}
            </Pressable>
          ))}
        {ghost !== undefined && (
          <div className="absolute inset-y-0 right-page left-14">
            <div
              data-slot="drop-ghost"
              style={{ top: toPx(ghost.start) + 2, height: toPx(ghost.end - ghost.start) - 4 }}
              className="absolute inset-x-0 z-20 flex items-start rounded-surface border-2 border-dashed border-selected-outline bg-background/60 px-3 pt-1 text-caption font-bold"
            >
              <span className="tabular">
                {m.plan_drop_at({ time: formatClock(toTime(ghost.start)) })}
              </span>
            </div>
          </div>
        )}
        {draft !== undefined && (
          <div className="absolute inset-y-0 right-page left-14">
            <NewBlock
              start={draft.start}
              end={draft.end}
              title={draft.title}
              onTitle={(title) => setDraft((now) => (now === undefined ? now : { ...now, title }))}
              onCancel={() => setDraft(undefined)}
              onKeep={async (title) => {
                const kept = await onCreate({
                  title,
                  start: toTime(draft.start),
                  end: toTime(draft.end),
                });
                if (kept) setDraft(undefined);
                return kept;
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
