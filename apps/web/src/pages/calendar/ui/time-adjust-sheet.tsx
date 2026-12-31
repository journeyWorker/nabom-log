import { Effect } from "effect";
import { useEffect, useState } from "react";
import {
  BUTTON_STEP,
  blockOf,
  shifted,
  lastEndFor,
  shownMinutes,
  spanOf,
  toTime,
  useScheduleActions,
  type Entry,
  type Span,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock, type ClockTime } from "~/shared/lib/clock.ts";
import { type BrowserOperationError, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { BottomSheet, Button, DrawerTitle, Input } from "~/shared/ui/index.ts";

/**
 * `시간 맞추기`: the start and the end of a block, each moved five minutes at a time or rolled on the device's own clock.
 * What is changed is the plan's time for a plan that is not done and the real time for one that is done, and the head says
 * which. The block moves as the buttons are pressed (`onPreview`), from 600px the sheet is a small window beside the time
 * so the axis is not covered, and `저장` is the act: it is not pressed while the end is not after the start. Today's plan that has begun has
 * `지금 끝났어요`: its end is now, and it is done.
 */
export function TimeAdjustSheet({
  entry,
  now,
  onPreview,
  onClose,
  onSaved,
}: {
  /** The block whose time is set; the sheet is open while one is given. */
  readonly entry: Entry | undefined;
  /** Minutes since midnight when the day is today. */
  readonly now: number | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onClose: () => void;
  /** The time was kept: what a page that holds a copy of it (the fields of a plan's page) takes. */
  readonly onSaved?: ((time: { start: string; end: string }) => void) | undefined;
}) {
  /* the body keeps the last block while the sheet slides away, and is the newest read of it: a plan that was done meanwhile is set in its real time. Each opening is a new body, so a reopened block is not the one that was closed */
  const [shown, setShown] = useState(entry);
  const [opened, setOpened] = useState({ open: entry !== undefined, times: 0 });
  if (entry !== undefined && entry !== shown) setShown(entry);
  if ((entry !== undefined) !== opened.open)
    setOpened({ open: entry !== undefined, times: opened.times + (entry === undefined ? 0 : 1) });
  return (
    <BottomSheet
      open={entry !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          onPreview(undefined);
          onClose();
        }
      }}
    >
      {shown !== undefined && (
        <AdjustBody
          key={`${shown.key}:${opened.times}`}
          entry={shown}
          now={now}
          onPreview={onPreview}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </BottomSheet>
  );
}

function TimeRow({
  what,
  value,
  onChange,
}: {
  readonly what: string;
  readonly value: ClockTime;
  readonly onChange: (time: ClockTime) => void;
}) {
  return (
    <div role="group" aria-label={what} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-label font-medium">{what}</span>
        <Input
          type="time"
          step={300}
          aria-label={m.plan_time_field({ what })}
          value={value}
          onChange={(event) => event.target.value !== "" && onChange(event.target.value)}
          className="tabular h-target w-36 rounded-control bg-card px-3 text-center md:text-base"
        />
      </div>
      <p aria-live="polite" className="tabular text-center text-title font-bold">
        {formatClock(value)}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => onChange(shifted(value, -BUTTON_STEP))}
        >
          {m.plan_time_earlier()}
        </Button>
        <Button
          variant="outline"
          size="touch"
          className="flex-1"
          onClick={() => onChange(shifted(value, BUTTON_STEP))}
        >
          {m.plan_time_later()}
        </Button>
      </div>
    </div>
  );
}

function AdjustBody({
  entry,
  now,
  onPreview,
  onClose,
  onSaved,
}: {
  readonly entry: Entry;
  readonly now: number | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onClose: () => void;
  readonly onSaved: ((time: { start: string; end: string }) => void) | undefined;
}) {
  const actions = useScheduleActions();
  const block = blockOf(entry);
  const [first] = useState(() => ({
    start: toTime(block?.start ?? 0),
    end: toTime(block?.end ?? 60),
  }));
  const [start, setStart] = useState(first.start);
  const [end, setEnd] = useState(first.end);
  const [saving, setSaving] = useState(false);
  const valid = end > start;
  const changed = start !== first.start || end !== first.end;
  const done = entry.state === "done";
  /* the end of a plan that is done is now when `지금 끝났어요` is pressed; the start is the planned one */
  const plannedStart = entry.when?.kind === "timed" ? entry.when.start : first.start;
  const planned = shownMinutes(plannedStart);
  const canEndNow = now !== undefined && planned < now && now <= lastEndFor(planned);

  useEffect(() => {
    if (valid) onPreview(spanOf(start, end));
  }, [start, end, valid, onPreview]);

  const finish = (write: Effect.Effect<boolean, BrowserOperationError>): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        setSaving(true);
        const kept = yield* write;
        setSaving(false);
        if (!kept) return;
        onPreview(undefined);
        onClose();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );
  const save = (): Promise<void> =>
    finish(
      Effect.gen(function* () {
        const { ref } = entry;
        let kept: boolean;
        if (done || ref.kind !== "item") {
          kept = yield* tryPromise(() => actions.recordTime(entry, { start, end }));
        } else {
          const { id } = ref;
          kept = yield* tryPromise(() =>
            actions.update(id, { when: { kind: "timed", start, end } }),
          );
        }
        if (kept) onSaved?.({ start, end });
        return kept;
      }),
    );
  const endNow = (): Promise<void> =>
    finish(
      Effect.gen(function* () {
        if (now === undefined) return false;
        if (!done && !(yield* tryPromise(() => actions.toggle(entry)))) return false;
        return yield* tryPromise(() =>
          actions.recordTime(entry, {
            start: plannedStart,
            end: toTime(now),
          }),
        );
      }),
    );

  return (
    <div className="flex flex-col gap-4">
      <DrawerTitle className="text-title font-bold">
        {done ? m.plan_time_title_actual() : m.plan_time_title_plan()}
      </DrawerTitle>
      <p className="text-label text-muted-foreground">{entry.title}</p>
      <TimeRow what={m.plan_time_start()} value={start} onChange={setStart} />
      <TimeRow what={m.plan_time_end()} value={end} onChange={setEnd} />
      {!valid && (
        <p role="alert" className="text-label text-destructive">
          {m.plan_time_invalid()}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button
          size="primary"
          disabled={!valid || !changed}
          pending={saving}
          onClick={() => void save()}
        >
          {m.common_save()}
        </Button>
        {canEndNow && (
          <Button variant="outline" size="touch" disabled={saving} onClick={() => void endNow()}>
            {m.plan_time_now()}
          </Button>
        )}
      </div>
    </div>
  );
}
