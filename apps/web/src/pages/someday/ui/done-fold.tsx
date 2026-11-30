import type { ReactNode } from "react";
import { m } from "~/shared/i18n/index.ts";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import { TILE } from "./tile-group.tsx";

/** What names the fold's one group. */
const FOLD = "done";

/**
 * `해낸 것 N개` at the end of 언젠가's lines, shut: the to-dos done on earlier visits stay out of the way of the ones still
 * waiting (Avara's `ui-accordion`), and a press opens them under it in 200ms, what is below giving room (a circle there
 * takes one back). The to-dos done in this visit are not here: they stay in their own places, where the circle was
 * pressed. The lines it holds (`children`) are `li`s.
 */
export function DoneFold({
  count,
  open,
  onOpenChange,
  children,
}: {
  readonly count: number;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}) {
  return (
    <MotionRow className={TILE}>
      <Accordion
        type="single"
        collapsible
        value={open ? FOLD : ""}
        onValueChange={(value) => onOpenChange(value === FOLD)}
      >
        <AccordionItem value={FOLD}>
          <AccordionTrigger className="px-4 focus-visible:ring-inset">
            {m.someday_done_fold({ count })}
          </AccordionTrigger>
          <AccordionContent>
            <ul className="flex flex-col gap-0.5">{children}</ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </MotionRow>
  );
}
