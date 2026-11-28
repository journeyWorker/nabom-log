import { useEffect, useState } from "react";
import { useScheduleActions, type Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClock, makeTime, type ClockTime } from "~/shared/lib/clock.ts";
import { BottomSheet, Button, DrawerTitle, Input } from "~/shared/ui/index.ts";
import { blockOf, toMinutes, toTime } from "../model/day-axis.ts";
import { BUTTON_STEP, shifted, type Span } from "../model/time-steps.ts";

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
}: {
  /** The block whose time is set; the sheet is open while one is given. */
  readonly entry: Entry | undefined;
  /** Minutes since midnight when the day is today. */
  readonly now: number | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onClose: () => void;
}) {
  /* the body keeps the last block while the sheet slides away */
  const [shown, setShown] = useState(entry);
  if (entry !== undefined && entry.key !== shown?.key) setShown(entry);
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
          key={shown.key}
          entry={shown}
          now={now}
          onPreview={onPreview}
          onClose={onClose}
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
}: {
  readonly entry: Entry;
  readonly now: number | undefined;
  readonly onPreview: (span: Span | undefined) => void;
  readonly onClose: () => void;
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
  const canEndNow = now !== undefined && toMinutes(plannedStart) < now;

  useEffect(() => {
    if (valid) onPreview({ start: toMinutes(start), end: toMinutes(end) });
  }, [start, end, valid, onPreview]);

  const finish = async (write: () => Promise<boolean>): Promise<void> => {
    setSaving(true);
    const kept = await write();
    setSaving(false);
    if (!kept) return;
    onPreview(undefined);
    onClose();
  };
  const save = (): Promise<void> =>
    finish(() =>
      done || entry.ref.kind !== "item"
        ? actions.recordTime(entry, { start, end })
        : actions.update(entry.ref.id, { when: { kind: "timed", start, end } }),
    );
  const endNow = (): Promise<void> =>
    finish(async () => {
      if (now === undefined) return false;
      if (!done && !(await actions.toggle(entry))) return false;
      return actions.recordTime(entry, {
        start: plannedStart,
        end: makeTime(Math.floor(now / 60), now % 60),
      });
    });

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
