import { useId } from "react";
import { m } from "~/shared/i18n/index.ts";
import {
  Field,
  FieldLabel,
  NativeSelect,
  NativeSelectOption,
  RoundCheck,
} from "~/shared/ui/index.ts";
import type { ScheduleFields } from "../model/schedule-fields.ts";

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const LAST_DAY = "-1";

/**
 * The repeat of a new plan: every month, on the day the select holds (recurrence-rules changes this place later). The
 * round check of the stickers is the whole row, so it is 44px high and pressable.
 */
export function RepeatFields({
  fields,
  onPatch,
}: {
  readonly fields: ScheduleFields;
  readonly onPatch: (fields: Partial<ScheduleFields>) => void;
}) {
  const repeatId = useId();
  const dayId = useId();
  const { repeat, day } = fields;

  return (
    <>
      <Field orientation="horizontal">
        <RoundCheck
          id={repeatId}
          checked={repeat}
          onCheckedChange={(selected) => {
            // a repeat does not span days
            onPatch({ repeat: selected, ...(selected ? { endOn: "" } : {}) });
          }}
          aria-labelledby={`${repeatId}-label`}
          size="mark"
        />
        <FieldLabel
          id={`${repeatId}-label`}
          htmlFor={repeatId}
          className="min-h-target cursor-pointer text-body leading-normal"
        >
          {m.repeat_label()}
        </FieldLabel>
      </Field>
      {repeat && (
        <Field className="gap-1">
          <FieldLabel htmlFor={dayId}>{m.repeat_day_label()}</FieldLabel>
          <NativeSelect
            id={dayId}
            size="touch"
            className="w-full"
            value={day}
            onChange={(event) => onPatch({ day: event.target.value })}
          >
            {DAYS.map((value) => (
              <NativeSelectOption key={value} value={String(value)}>
                {m.repeat_day_option({ day: value })}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value={LAST_DAY}>{m.repeat_last_day()}</NativeSelectOption>
          </NativeSelect>
        </Field>
      )}
    </>
  );
}
