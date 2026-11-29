import { useId, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock } from "~/shared/lib/clock.ts";
import { addDays, formatFullDate } from "~/shared/lib/dates.ts";
import {
  BottomSheet,
  Button,
  DrawerTitle,
  FieldError,
  Segmented,
  TimePickerSheet,
} from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { withTimed, type Problems, type ScheduleFields } from "../model/schedule-fields.ts";
import { PickRow } from "./pick-row.tsx";
import { Tile } from "./tile.tsx";

/** What a person opens (the rows of a time, the last day) gives its surroundings room in 200ms, and gives it back in the same (D40). */
const SPAN = 0.2;

const KINDS = [
  { value: "allDay", label: m.day_all_day() },
  { value: "timed", label: m.day_timed() },
] as const;

/**
 * When a plan is: `종일 | 시간 지정`, and under the one chosen its rows. A time has `시작` and `끝` (the end may be left
 * empty; turning it on puts the hour after the start in the sheet first); a day has `끝 날짜`, which makes it several.
 * The start and the end are chosen on the sheet of the wheels, the last day on the month's sheet.
 */
export function TimeRows({
  fields,
  problems,
  actual,
  onPatch,
  onAdjust,
}: {
  readonly fields: ScheduleFields;
  readonly problems: Problems;
  /** When it really was, once the plan is done and was at a time: the start and the end rows say it and open `시간 맞추기` (`onAdjust`) instead of the wheels. */
  readonly actual?: { readonly start: string; readonly end: string } | undefined;
  readonly onPatch: (fields: Partial<ScheduleFields>) => void;
  readonly onAdjust?: (() => void) | undefined;
}) {
  const label = useId();
  const [sheet, setSheet] = useState<"start" | "end" | "endOn" | undefined>(undefined);
  const close = (): void => setSheet(undefined);
  const { timed, start, end, endOn, on } = fields;

  return (
    <Tile>
      <div role="group" aria-labelledby={label} className="flex flex-col gap-2 px-4 pt-3 pb-2">
        <span id={label} className="text-label font-medium">
          {m.day_time_label()}
        </span>
        <Segmented
          options={KINDS}
          value={timed ? "timed" : "allDay"}
          onValueChange={(next) => onPatch(withTimed(fields, next === "timed"))}
          aria-labelledby={label}
        />
      </div>
      <Collapse show={timed} opens={SPAN} closes={SPAN}>
        <div className="flex flex-col">
          <PickRow
            indent
            label={m.day_time_start()}
            value={formatClock(actual?.start ?? start)}
            onPress={onAdjust ?? (() => setSheet("start"))}
          />
          <PickRow
            indent
            label={m.day_time_end()}
            value={
              actual !== undefined
                ? formatClock(actual.end)
                : end === ""
                  ? m.time_none()
                  : formatClock(end)
            }
            invalid={problems.end}
            onPress={onAdjust ?? (() => setSheet("end"))}
          />
          <Collapse show={problems.end} opens={SPAN} closes={SPAN}>
            <FieldError className="pb-2 pl-8" role="alert">
              {m.day_end_before_start()}
            </FieldError>
          </Collapse>
        </div>
      </Collapse>
      <Collapse show={!timed} opens={SPAN} closes={SPAN}>
        <div className="flex flex-col">
          <PickRow
            label={m.day_end_date()}
            value={endOn === "" ? m.time_none() : formatFullDate(endOn)}
            invalid={problems.endOn}
            onPress={() => setSheet("endOn")}
          />
          <Collapse show={problems.endOn} opens={SPAN} closes={SPAN}>
            <FieldError className="px-4 pb-2" role="alert">
              {m.day_end_date_before_start()}
            </FieldError>
          </Collapse>
        </div>
      </Collapse>

      <TimePickerSheet
        open={sheet === "start"}
        onOpenChange={(open) => !open && close()}
        title={m.day_time_start()}
        value={start === "" ? "09:00" : start}
        onDone={(time) => {
          onPatch({ start: time });
          close();
        }}
      />
      <TimePickerSheet
        open={sheet === "end"}
        onOpenChange={(open) => !open && close()}
        title={m.day_time_end()}
        value={end === "" ? anHourAfter(start) : end}
        clearLabel={m.day_time_clear()}
        {...(end === ""
          ? {}
          : {
              onClear: () => {
                onPatch({ end: "" });
                close();
              },
            })}
        onDone={(time) => {
          onPatch({ end: time });
          close();
        }}
      />
      <BottomSheet open={sheet === "endOn"} onOpenChange={(open) => !open && close()}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{m.day_end_date()}</DrawerTitle>
          <DayCalendar
            mode="day"
            selected={endOn === "" ? undefined : endOn}
            min={addDays(on, 1)}
            initialMonth={(endOn === "" ? addDays(on, 1) : endOn).slice(0, 7)}
            onSelect={(date) => {
              onPatch({ endOn: date });
              close();
            }}
          />
          {endOn !== "" && (
            <Button
              variant="ghost"
              size="touch"
              onClick={() => {
                onPatch({ endOn: "" });
                close();
              }}
            >
              {m.day_end_date_clear()}
            </Button>
          )}
        </div>
      </BottomSheet>
    </Tile>
  );
}
