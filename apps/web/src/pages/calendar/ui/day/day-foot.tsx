import type { DayRecordRead } from "~/entities/day-record/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { Follow } from "~/shared/ui/motion/index.ts";
import type { Slide } from "../../model/use-slide-length.ts";
import { DayAddLine } from "../day-add-line.tsx";
import { DayMemo } from "./day-memo.tsx";

/**
 * What stands under the day's rows, in the list and in the band: the line that writes the next one, and what is said of
 * the writes of the day (waiting, refused). The band's routines and its plans are written in the same place of the day:
 * what is said of their writes waiting is said once, in the place held for it. The memo of the day ends it, in both views.
 */
export function DayFoot({
  date,
  online,
  read,
  rows,
  slide,
  onAdded,
  record,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
  /** The day's plans are read: before that nothing is written on it. */
  readonly read: boolean;
  /** How many lines the day has. */
  readonly rows: number;
  /** How it follows the rows over it. */
  readonly slide: Slide;
  readonly onAdded: () => void;
  /** What the day holds besides its plans: its memo is the last of what is written on it. */
  readonly record: DayRecordRead;
}) {
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "schedule", date);
  const scheduleUnsent = useUnsentAt(owner, "schedule", date, online);
  const routineUnsent = useUnsentAt(owner, "routine", date, online);
  return (
    <Follow slides={slide.slides} turn={slide.turn}>
      {read && (
        <>
          <DayAddLine date={date} rows={rows} onAdded={onAdded} />
          {/* the place of what is said of the writes waiting (the plans' and the routines') is held under the line: saying it moves nothing */}
          <div className="flex h-5">
            <UnsentMark show={scheduleUnsent || routineUnsent} />
          </div>
          <RefusalLines messages={reasons} />
          <DayMemo key={date} date={date} record={record} online={online} />
        </>
      )}
    </Follow>
  );
}
