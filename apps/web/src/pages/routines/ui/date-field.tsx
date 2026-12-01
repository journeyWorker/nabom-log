import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday, type LocalDate } from "~/shared/lib/dates.ts";
import { BottomSheet, Button, DrawerTitle, PickRow } from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

/**
 * A day to choose, as a line of a tile (`PickRow`, as a plan's `날짜`): the label at the left, the chosen day (or the
 * word for none) at the right, and a press opens the month. Choosing a day is the act (no second confirm). With
 * `onClear` the day may stay unset.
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
    <>
      <PickRow
        label={label}
        value={value === undefined ? m.routine_rest_unset() : formatShortWeekday(value)}
        onPress={() => setOpen(true)}
      />
      <BottomSheet open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{label}</DrawerTitle>
          <DayCalendar
            mode="day"
            selected={value}
            min={min}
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
    </>
  );
}
