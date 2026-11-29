import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, type LocalDate, monthOf } from "~/shared/lib/dates.ts";
import { BottomSheet, Button, DrawerTitle, Field, FieldLabel } from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

/**
 * A day to choose, shown as a field: the label, and the chosen day (or the word for none) on a 44px button that opens
 * the month. Choosing a day is the act (no second confirm). With `onClear` the field may stay unset.
 */
export function DateField({
  label,
  value,
  min,
  onChange,
  onClear,
}: {
  readonly label: string;
  readonly value: LocalDate | undefined;
  readonly min: LocalDate;
  readonly onChange: (date: LocalDate) => void;
  readonly onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Field className="gap-1">
      <FieldLabel>{label}</FieldLabel>
      <Button
        variant="outline"
        size="touch"
        className="w-full justify-start rounded-control bg-card px-4 text-base font-normal"
        onClick={() => setOpen(true)}
      >
        {value === undefined ? m.routine_rest_unset() : formatShortWeekday(value)}
      </Button>
      <BottomSheet open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{label}</DrawerTitle>
          <DayCalendar
            mode="day"
            selected={value}
            min={min}
            initialMonth={monthOf(value ?? min)}
            onSelect={(date) => {
              setOpen(false);
              onChange(date);
            }}
          />
          {onClear !== undefined && value !== undefined && (
            <Button
              variant="ghost"
              size="touch"
              onClick={() => {
                setOpen(false);
                onClear();
              }}
            >
              {m.routine_rest_unset()}
            </Button>
          )}
        </div>
      </BottomSheet>
    </Field>
  );
}
