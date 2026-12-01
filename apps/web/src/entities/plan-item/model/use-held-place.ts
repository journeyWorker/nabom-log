import { useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { newSlot, type TimeBlock } from "./day-axis.ts";
import type { Span } from "./time-steps.ts";

/**
 * Where a to-do in hand is put on a day's hours (D104), one rule for every axis that takes one (the day tab's, `날짜에
 * 놓기`): at the hour that is pressed wherever in it the press was, or at the end of the plan that is there (`newSlot`).
 * The hour the pointer or the focus is on (`HourAxis`'s `onOver`) is outlined first where a press would put it (`aimed`),
 * and each hour's place is named for what a press does (`오전 9시에 놓기`). `blocks` are the plans the to-do does not move
 * past: not the to-do itself when it is already on the day.
 */
export const useHeldPlace = (
  held: boolean,
  blocks: ReadonlyArray<TimeBlock>,
): {
  readonly aimed: Span | undefined;
  readonly onOver: (hour: number | undefined) => void;
  readonly slotAt: (hour: number) => Span;
  readonly slotLabel: (hour: string) => string;
} => {
  const [over, setOver] = useState<number | undefined>(undefined);
  const slotAt = (hour: number): Span => newSlot(hour * 60, blocks);
  return {
    aimed: held && over !== undefined ? slotAt(over) : undefined,
    onOver: setOver,
    slotAt,
    slotLabel: (hour) => m.day_slot_place({ hour }),
  };
};
