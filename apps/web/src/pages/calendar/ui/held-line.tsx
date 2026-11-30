import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Alert, Button } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * The line over the day's axis while a to-do is in hand (`날짜에 놓기` from 600px): an `Alert` (a `status`, no title) that
 * says which one it is and has `그만두기`. It opens and closes in 200ms around what is under it (D40); it says its words
 * until it is shut.
 */
export function HeldLine({
  item,
  onCancel,
}: {
  readonly item: PlanItem | undefined;
  readonly onCancel: () => void;
}) {
  return (
    <Collapse show={item !== undefined} opens={0.2} closes={0.2}>
      {/* the room around the card is the wrapper's: `Collapse` cuts what is outside its box */}
      <div className="px-page pt-1 pb-3">
        <Alert
          role="status"
          action={
            <Button variant="ghost" size="touch" onClick={onCancel}>
              {m.plan_held_cancel()}
            </Button>
          }
        >
          <span className="block truncate">{m.plan_held({ title: item?.title ?? "" })}</span>
        </Alert>
      </div>
    </Collapse>
  );
}
