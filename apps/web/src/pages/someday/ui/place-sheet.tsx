import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { BottomSheet, DatePicker, DrawerTitle } from "~/shared/ui/index.ts";

/** The to-do a day is chosen for: just what the sheet and the write need of it. */
export interface Placing {
  readonly id: string;
  readonly title: string;
}

/**
 * `날짜에 놓기`: the day a to-do with no day goes to, chosen in a sheet (the day is the only thing it takes: a time is put
 * on it on the day's page). Choosing is the act: the to-do goes there, `onPlaced` runs, and a toast offers 되돌리기.
 */
export function PlaceSheet({
  placing,
  onClose,
  onPlaced,
}: {
  readonly placing: Placing | undefined;
  readonly onClose: () => void;
  readonly onPlaced?: () => void;
}) {
  const { promote } = useScheduleActions();
  return (
    <BottomSheet open={placing !== undefined} onOpenChange={(open) => !open && onClose()}>
      {placing !== undefined && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="text-title font-bold">{m.someday_promote()}</DrawerTitle>
            <p className="line-clamp-2 break-words text-label text-muted-foreground">
              {placing.title}
            </p>
          </div>
          <DatePicker
            onSelect={(date) =>
              void promote(placing.id, date).then((sent) => {
                if (!sent) return;
                onClose();
                onPlaced?.();
              })
            }
          />
        </div>
      )}
    </BottomSheet>
  );
}
