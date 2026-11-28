import { useState } from "react";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter } from "~/shared/lib/clock.ts";
import { formatFullDate, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { BottomSheet, Button, DatePicker, DrawerTitle, Input } from "~/shared/ui/index.ts";
import { usePutOnDay } from "../model/put-on-day.ts";

/** The time a to-do gets when `시간 정하기` is chosen before a time is typed. */
const NOON = "12:00";

/**
 * `날짜에 놓기` on a narrow window: the to-dos held (one, or the rest of an event's, in order) are put on a day and a time
 * one after the other. The day is chosen on the month, then the time (or none). Putting is the act and is kept at once:
 * the sheet goes on to the next to-do, and closes after the last or at `닫기`. From 600px a to-do is put by pressing a free place of the
 * day's axis instead, and this sheet is not opened.
 */
export function PlaceSheet({
  targets,
  onClose,
}: {
  /** The to-dos to put, in order; the sheet is open while there are some. */
  readonly targets: ReadonlyArray<PlanItem> | undefined;
  readonly onClose: () => void;
}) {
  return (
    <BottomSheet open={targets !== undefined} onOpenChange={(open) => !open && onClose()}>
      {targets !== undefined && <PlaceBody targets={targets} onClose={onClose} />}
    </BottomSheet>
  );
}

function PlaceBody({
  targets,
  onClose,
}: {
  readonly targets: ReadonlyArray<PlanItem>;
  readonly onClose: () => void;
}) {
  const { put } = usePutOnDay();
  const [at, setAt] = useState(0);
  const [day, setDay] = useState<LocalDate | undefined>(undefined);
  const [timing, setTiming] = useState(false);
  const [time, setTime] = useState(NOON);
  const [waiting, setWaiting] = useState(false);
  const target = targets[at];

  if (target === undefined) return null;

  const next = (): void => {
    setDay(undefined);
    setTiming(false);
    setTime(NOON);
    if (at + 1 >= targets.length) onClose();
    else setAt(at + 1);
  };
  const place = async (withTime: boolean): Promise<void> => {
    if (day === undefined || waiting) return;
    setWaiting(true);
    const kept = await put(
      target,
      day,
      withTime ? { start: time, end: anHourAfter(time) } : undefined,
    );
    setWaiting(false);
    if (kept) next();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col">
        <DrawerTitle className="flex items-baseline justify-between gap-2 text-label font-normal text-muted-foreground">
          <span>{m.plan_sheet_title()}</span>
          {targets.length > 1 && <span className="tabular">{`${at + 1} / ${targets.length}`}</span>}
        </DrawerTitle>
        <h2 className="text-title font-bold">{target.title}</h2>
      </div>
      {day === undefined ? (
        <DatePicker min={todayOf()} onSelect={setDay} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-body font-bold">{formatFullDate(day)}</p>
          {timing ? (
            <div className="flex items-center gap-2">
              <Input
                type="time"
                step={300}
                aria-label={m.plan_sheet_time()}
                value={time}
                onChange={(event) => event.target.value !== "" && setTime(event.target.value)}
                className="tabular h-target flex-1 rounded-control bg-card px-3 md:text-base"
              />
              <Button size="touch" pending={waiting} onClick={() => void place(true)}>
                {m.plan_sheet_put()}
              </Button>
            </div>
          ) : (
            <>
              <Button size="primary" pending={waiting} onClick={() => void place(false)}>
                {m.plan_sheet_untimed()}
              </Button>
              <Button variant="outline" size="touch" onClick={() => setTiming(true)}>
                {m.plan_sheet_time()}
              </Button>
            </>
          )}
          <Button variant="ghost" size="touch" onClick={() => setDay(undefined)}>
            {m.plan_sheet_back()}
          </Button>
        </div>
      )}
      <div className="flex gap-2">
        {targets.length > 1 && (
          <Button variant="ghost" size="touch" className="flex-1" onClick={next}>
            {m.plan_sheet_skip()}
          </Button>
        )}
        <Button variant="ghost" size="touch" className="flex-1" onClick={onClose}>
          {m.common_close()}
        </Button>
      </div>
    </div>
  );
}
