import { useState } from "react";
import { m } from "../i18n/index.ts";
import type { ClockTime } from "../lib/clock.ts";
import { BottomSheet, DrawerTitle } from "./bottom-sheet.tsx";
import { TimePicker } from "./time-picker.tsx";
import { Button } from "./waiting-button.tsx";

function PickerBody({
  title,
  value,
  clearLabel,
  onDone,
  onClear,
}: {
  readonly title: string;
  readonly value: ClockTime;
  readonly clearLabel?: string | undefined;
  readonly onDone: (time: ClockTime) => void;
  readonly onClear?: (() => void) | undefined;
}) {
  const [time, setTime] = useState(value);
  return (
    <div className="flex flex-col gap-4">
      <DrawerTitle className="text-center text-title font-bold">{title}</DrawerTitle>
      <TimePicker value={time} onChange={setTime} />
      <div className="flex flex-col gap-2">
        {onClear !== undefined && clearLabel !== undefined && (
          <Button variant="ghost" size="touch" onClick={onClear}>
            {clearLabel}
          </Button>
        )}
        <Button size="primary" onClick={() => onDone(time)}>
          {m.time_done()}
        </Button>
      </div>
    </div>
  );
}

/**
 * The sheet that chooses a time of day: 오전·오후, the hour and the minute (in steps of five) on the columns of
 * `TimePicker`, which the finger rolls and the keyboard and a reader choose on, and `완료`. `onDone` gets the time as
 * `HH:MM`; leaving the sheet any other way (the scrim, Esc, a drag down) chooses nothing. `onClear` is for a time that
 * may be left empty (an end).
 */
export function TimePickerSheet({
  open,
  onOpenChange,
  title,
  value,
  onDone,
  clearLabel,
  onClear,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** What is chosen: `시작`, `끝`. */
  readonly title: string;
  readonly value: ClockTime;
  readonly onDone: (time: ClockTime) => void;
  readonly clearLabel?: string;
  readonly onClear?: () => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <PickerBody
        title={title}
        value={value}
        clearLabel={clearLabel}
        onDone={onDone}
        onClear={onClear}
      />
    </BottomSheet>
  );
}
