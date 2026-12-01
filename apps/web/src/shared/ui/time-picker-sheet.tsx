import { useState } from "react";
import { m } from "../i18n/index.ts";
import { speakClock, type ClockTime } from "../lib/clock.ts";
import { BottomSheet, DrawerTitle } from "./bottom-sheet.tsx";
import { TimePicker } from "./time-picker.tsx";
import { Button } from "./waiting-button.tsx";

/**
 * The sheet that chooses a time of day: 오전·오후, the hour and the minute (in steps of five) on the columns of
 * `TimePicker`, which the finger rolls and the keyboard and a reader choose on, and `완료`. `onDone` gets the time as
 * `HH:MM`; leaving the sheet any other way (the scrim, Esc, a drag down) chooses nothing. `onClear` is for a time that
 * may be left empty (an end).
 *
 * A reader is told the time first: the sheet is named by its title and described by the time it holds (`시작, 오전 10시`),
 * and the focus goes to the hour column, whose chosen line is the active one. The lines of the columns are read only
 * inside their columns, one at a time, never as one line of numbers on the sheet.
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
  /* the time being chosen, which starts again from `value` each time the sheet opens */
  const [time, setTime] = useState(value);
  const [opened, setOpened] = useState(open);
  if (open !== opened) {
    setOpened(open);
    if (open) setTime(value);
  }
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} description={speakClock(time)}>
      <div className="flex flex-col gap-4">
        <DrawerTitle className="text-center text-title font-bold">{title}</DrawerTitle>
        <TimePicker value={time} onChange={setTime} autoFocus />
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
    </BottomSheet>
  );
}
