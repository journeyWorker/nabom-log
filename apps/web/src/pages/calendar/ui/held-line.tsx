import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * The line over the day's axis while a to-do is in hand (`날짜에 놓기` from 600px): which one it is and `그만두기`. It
 * opens and closes in 200ms around what is under it (D40); it says its words until it is shut.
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
      <div role="status" className="flex items-center justify-between gap-2 px-page">
        <p className="min-w-0 truncate text-label">{m.plan_held({ title: item?.title ?? "" })}</p>
        <Button variant="ghost" size="touch" onClick={onCancel}>
          {m.plan_held_cancel()}
        </Button>
      </div>
    </Collapse>
  );
}
