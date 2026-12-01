import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * The line under the day's scroll while a to-do is in hand (`날짜에 놓기` from 600px): a `status` of one line (44px) with
 * the words that say which one it is and where to press, and `그만두기`. No card, no ground: words and one button. It is
 * at the foot of the day, not over it: the day's rows and hours are drawn from its top, so a line that opens at its foot
 * shortens what is seen of the day and moves nothing of it (D40), where one over the day pushed every row down and gave
 * them back as the to-do was put. It opens and closes in 200ms around what is above it; it says its words until it is shut.
 * In a narrow column (a fold's 347px) the title is what gives way (cut with `…`): how to put it and `그만두기` are what
 * the line is for, and they are always there whole.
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
      <div role="status" data-slot="held-line" className="flex h-11 items-center gap-2 px-page">
        <span className="flex min-w-0 flex-1 gap-1 text-label font-medium">
          <span className="min-w-0 truncate">
            {m.plan_held_title({ title: item?.title ?? "" })}
          </span>
          <span data-slot="held-how" className="shrink-0">
            {m.plan_held()}
          </span>
        </span>
        <Button variant="ghost" size="touch" onClick={onCancel}>
          {m.plan_held_cancel()}
        </Button>
      </div>
    </Collapse>
  );
}
