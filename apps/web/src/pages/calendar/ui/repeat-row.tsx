import { Effect } from "effect";
import { useState } from "react";
import { useScheduleActions, type Entry } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { partsOf } from "~/shared/lib/dates.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { BottomSheet, Button, DrawerTitle, PickRow, Tile, usePageBack } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * Whether a plan can become a repeat: one on a day (its own, not a repeat's day), at a time or all day, that was not put
 * there by a postponement and has not been postponed. The server decides the same (`repeat-item`) and refuses the rest.
 */
export const canRepeat = (entry: Entry): boolean =>
  entry.ref.kind === "item" &&
  entry.state !== "postponed" &&
  !entry.cameFrom &&
  entry.movedTo === undefined &&
  entry.when?.kind !== "span";

/**
 * `매월 반복`: the row that opens the sheet where a plan is made the first of a repeat every month, on the day it is on.
 * It is one write the server decides whole, made at once, so what was changed on the page and not saved would go with the
 * plan: the row waits (`locked`) until it is saved, and says so.
 */
export function RepeatRow({
  entry,
  locked,
}: {
  readonly entry: Entry;
  /** Something on the page is changed and not saved. */
  readonly locked: boolean;
}) {
  const actions = useScheduleActions();
  const leave = usePageBack();
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const day = m.repeat_day_option({ day: partsOf(entry.on).day });

  const make = (): Promise<void> =>
    runBrowser(
      Effect.gen(function* () {
        setWaiting(true);
        const kept = yield* tryPromise(() => actions.repeatMonthly(entry));
        setWaiting(false);
        if (!kept) return;
        setOpen(false);
        leave();
      }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
    );

  return (
    <Tile>
      <PickRow
        label={m.repeat_label()}
        value={m.repeat_off()}
        locked={locked}
        onPress={() => setOpen(true)}
      />
      <Collapse show={locked} duration="base">
        <p className="px-4 pb-2 text-caption text-muted-foreground">{m.repeat_after_save()}</p>
      </Collapse>
      <BottomSheet open={open} onOpenChange={setOpen}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{m.repeat_sheet_title()}</DrawerTitle>
          <p className="text-body">{m.repeat_sheet_detail({ day })}</p>
          <Button size="primary" pending={waiting} onClick={() => void make()}>
            {m.repeat_make()}
          </Button>
        </div>
      </BottomSheet>
    </Tile>
  );
}
