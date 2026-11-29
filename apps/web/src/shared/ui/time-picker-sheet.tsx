import { useState } from "react";
import { m } from "../i18n/index.ts";
import { MINUTE_STEP, partsOfTime, timeOfParts, type ClockTime } from "../lib/clock.ts";
import { BottomSheet } from "./bottom-sheet.tsx";
import { DrawerTitle } from "./drawer.tsx";
import { Input } from "./input.tsx";
import { Segmented } from "./segmented.tsx";
import { Button } from "./waiting-button.tsx";
import { Wheels } from "./wheel-picker.tsx";

const pad = (value: number): string => String(value).padStart(2, "0");

const MERIDIEMS = [
  { value: "am", label: m.time_am() },
  { value: "pm", label: m.time_pm() },
] as const;
const HOURS = Array.from({ length: 12 }, (_, at) => ({
  value: String(at + 1),
  label: String(at + 1),
}));

/** The steps of the minute wheel, with the minute the time already has when it is between two (a time written elsewhere). */
const minutesOf = (minute: number): ReadonlyArray<{ value: string; label: string }> => {
  const steps = Array.from({ length: 60 / MINUTE_STEP }, (_, at) => at * MINUTE_STEP);
  return [...new Set([...steps, minute])]
    .toSorted((a, b) => a - b)
    .map((each) => ({ value: String(each), label: pad(each) }));
};

/** A number field of the sheet: 44px, 16px text, two digits wide. */
function ClockField({
  label,
  value,
  onChange,
  onBlur,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly onBlur: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
        onBlur={onBlur}
        className="tabular h-target w-16 rounded-md bg-card px-2 text-center md:text-base"
      />
      <span aria-hidden className="text-body text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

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
  /* what is being typed in a field, until it is left: the wheel moves with a valid number, the field keeps its text */
  const [typing, setTyping] = useState<{ hour?: string; minute?: string }>({});
  const { pm, hour, minute } = partsOfTime(time);

  const roll = (next: Partial<{ pm: boolean; hour: number; minute: number }>): void => {
    setTyping({});
    setTime(timeOfParts({ pm, hour, minute, ...next }));
  };
  const type = (field: "hour" | "minute", text: string): void => {
    const number = Number(text);
    // the fields say what the wheels say: the hour is 1 to 12 of the half of the day that is chosen, the minute 0 to 59;
    // a number past the end is not taken (the field keeps what it had), a 0 or nothing is waited on
    if (number > (field === "hour" ? 12 : 59)) return;
    setTyping({ ...typing, [field]: text });
    if (text === "" || (field === "hour" && number === 0)) return;
    setTime(
      timeOfParts({
        pm,
        hour: field === "hour" ? number : hour,
        minute: field === "hour" ? minute : number,
      }),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <DrawerTitle className="text-center text-title font-bold">{title}</DrawerTitle>
      <Wheels<string>
        columns={[
          {
            key: "meridiem",
            options: MERIDIEMS,
            value: pm ? "pm" : "am",
            onValueChange: (next) => roll({ pm: next === "pm" }),
          },
          {
            key: "hour",
            options: HOURS,
            value: String(hour),
            onValueChange: (next) => roll({ hour: Number(next) }),
          },
          {
            key: "minute",
            options: minutesOf(minute),
            value: String(minute),
            onValueChange: (next) => roll({ minute: Number(next) }),
          },
        ]}
      />
      {/* the wheels say nothing to a screen reader, so the same time is in two fields that do: they are the wheels' own reading, not a second control beside them, so they are for a reader and for the keyboard (drawn when one of them has the focus) and a person who looks has the wheels alone */}
      <div
        role="group"
        aria-label={m.time_picker_label()}
        className="sr-only flex items-center justify-center gap-3 focus-within:not-sr-only"
      >
        <Segmented
          options={MERIDIEMS}
          value={pm ? "pm" : "am"}
          onValueChange={(next) => roll({ pm: next === "pm" })}
          aria-label={m.time_meridiem()}
          className="w-28 flex-none"
        />
        <ClockField
          label={m.time_hour()}
          value={typing.hour ?? String(hour)}
          onChange={(text) => type("hour", text)}
          onBlur={() => setTyping({})}
        />
        <ClockField
          label={m.time_minute()}
          value={typing.minute ?? pad(minute)}
          onChange={(text) => type("minute", text)}
          onBlur={() => setTyping({})}
        />
      </div>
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
 * The sheet that chooses a time of day: 오전·오후, the hour and the minute (in steps of five) rolled on three wheels of
 * 44px lines, and `완료`; the same time is in fields for a reader and the keyboard (오전·오후, the hour 1 to 12 and the minute: what the wheels say, never another clock), which are drawn while one has the focus. `onDone` gets the time as `HH:MM`; leaving the sheet any
 * other way (the scrim, Esc, a drag down) chooses nothing. `onClear` is for a time that may be left empty (an end).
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
