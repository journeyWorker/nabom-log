import { useState } from "react";
import type { Placement } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import {
  addDays,
  formatShortWeekday,
  todayOf,
  type LocalDate,
  monthOf,
} from "~/shared/lib/dates.ts";
import { IconArrowRight, IconCalendar, IconCloud } from "~/shared/ui/art/index.ts";
import { BottomSheet, Button, RoundAction, DrawerTitle, showToast } from "~/shared/ui/index.ts";
import { DayCalendar } from "~/widgets/day-calendar/index.ts";

export interface DeferTarget {
  readonly title: string;
  /** The day the row sits on: a plan cannot be postponed to the day it is already on. */
  readonly on: LocalDate;
}

export interface DeferSheetProps {
  /** The sheet is open while a row is given. */
  readonly target: DeferTarget | undefined;
  /** Closing changes nothing. */
  readonly onClose: () => void;
  /** The person chose a destination: only now does anything change. */
  readonly onChoose: (to: Placement) => void;
}

/**
 * The postponement sheet: 내일, 날짜 고르기, 언젠가, 닫기. Choosing a date swaps the three buttons for a small month
 * in the same sheet. Nothing is drawn or recorded until a destination is chosen.
 */
export function DeferSheet({ target, onClose, onChoose }: DeferSheetProps) {
  /* the body keeps the last row while the sheet slides away */
  const [shown, setShown] = useState(target);
  if (
    target !== undefined &&
    (shown === undefined || target.title !== shown.title || target.on !== shown.on)
  )
    setShown(target);
  return (
    <BottomSheet open={target !== undefined} onOpenChange={(open) => !open && onClose()}>
      {shown !== undefined && <DeferBody target={shown} onClose={onClose} onChoose={onChoose} />}
    </BottomSheet>
  );
}

function DeferBody({
  target,
  onClose,
  onChoose,
}: {
  readonly target: DeferTarget;
  readonly onClose: () => void;
  readonly onChoose: (to: Placement) => void;
}) {
  const [picking, setPicking] = useState(false);
  const tomorrow = addDays(todayOf(), 1);

  const chooseDate = (on: LocalDate): void => {
    if (on === target.on) {
      showToast({ message: m.errors_same_day() });
      return;
    }
    onChoose({ kind: "date", on });
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-col items-center text-center">
        <DrawerTitle className="text-label font-normal text-muted-foreground">
          {m.deferral_label()}
        </DrawerTitle>
        <h2 className="text-title font-bold">{target.title}</h2>
      </div>
      {picking ? (
        <div className="w-full">
          <DayCalendar
            mode="day"
            min={tomorrow}
            initialMonth={monthOf(tomorrow)}
            onSelect={chooseDate}
            hint={m.deferral_picker_hint()}
          />
        </div>
      ) : (
        <div className="flex w-full justify-center gap-2 pt-2">
          {/* the day it is on cannot be the destination: that choice is shown as not available */}
          <div
            inert={tomorrow === target.on}
            className={tomorrow === target.on ? "opacity-40" : undefined}
          >
            <RoundAction
              icon={<IconArrowRight size={28} />}
              label={m.deferral_tomorrow()}
              sublabel={formatShortWeekday(tomorrow)}
              onClick={() => onChoose({ kind: "date", on: tomorrow })}
            />
          </div>
          <RoundAction
            icon={<IconCalendar size={28} />}
            label={m.deferral_pick_date()}
            onClick={() => setPicking(true)}
          />
          <RoundAction
            icon={<IconCloud size={28} />}
            label={m.deferral_someday()}
            onClick={() => onChoose({ kind: "someday" })}
          />
        </div>
      )}
      <div className="flex w-full gap-2">
        {picking && (
          <Button variant="ghost" size="touch" className="flex-1" onClick={() => setPicking(false)}>
            {m.deferral_picker_back()}
          </Button>
        )}
        <Button variant="ghost" size="touch" className="flex-1" onClick={onClose}>
          {m.deferral_close()}
        </Button>
      </div>
    </div>
  );
}
