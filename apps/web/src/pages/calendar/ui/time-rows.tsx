import { useId, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { anHourAfter, formatClock } from "~/shared/lib/clock.ts";
import { addDays, formatFullDate } from "~/shared/lib/dates.ts";
import {
  BottomSheet,
  Button,
  DatePicker,
  DrawerTitle,
  FieldError,
  Segmented,
  TimePickerSheet,
} from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";
import { withTimed, type Problems, type ScheduleFields } from "../model/schedule-fields.ts";
import { PickRow } from "./pick-row.tsx";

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
  onPatch,
}: {
  readonly fields: ScheduleFields;
  readonly problems: Problems;
  readonly onPatch: (fields: Partial<ScheduleFields>) => void;
}) {
  const label = useId();
  const [sheet, setSheet] = useState<"start" | "end" | "endOn" | undefined>(undefined);
  const close = (): void => setSheet(undefined);
  const { timed, start, end, endOn, on } = fields;

  return (
    <div className="flex flex-col">
      <div role="group" aria-labelledby={label} className="flex flex-col gap-2 pb-2">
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
            value={formatClock(start)}
            onPress={() => setSheet("start")}
          />
          <PickRow
            indent
            label={m.day_time_end()}
            value={end === "" ? m.time_none() : formatClock(end)}
            invalid={problems.end}
            onPress={() => setSheet("end")}
          />
          <Collapse show={problems.end} opens={SPAN} closes={SPAN}>
            <FieldError className="py-1 pl-4" role="alert">
              {m.day_end_before_start()}
            </FieldError>
          </Collapse>
        </div>
      </Collapse>
      <Collapse show={!timed && !fields.repeat} opens={SPAN} closes={SPAN}>
        <div className="flex flex-col">
          <PickRow
            label={m.day_end_date()}
            value={endOn === "" ? m.time_none() : formatFullDate(endOn)}
            invalid={problems.endOn}
            onPress={() => setSheet("endOn")}
          />
          <Collapse show={problems.endOn} opens={SPAN} closes={SPAN}>
            <FieldError className="py-1" role="alert">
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
          <DatePicker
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
    </div>
  );
}
