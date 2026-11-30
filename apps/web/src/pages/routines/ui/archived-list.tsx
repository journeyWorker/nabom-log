import type { RoutineState } from "@nabom/domain";
import { RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "~/shared/ui/index.ts";

/**
 * `보관한 루틴 N개`, closed until it is opened: the routines that were archived, to read. Nothing here brings one back
 * (the contract has no such operation), so a row is not pressable. It is the app's one folding group (`Accordion`): a
 * press on its line opens it in 200ms under it, with what is below giving room.
 */
export function ArchivedList({ routines }: { readonly routines: ReadonlyArray<RoutineState> }) {
  return (
    <Accordion type="single" collapsible>
      <AccordionItem value="archived">
        <AccordionTrigger className="flex-none justify-start gap-1">
          {m.routine_archived_list({ count: routines.length })}
        </AccordionTrigger>
        <AccordionContent>
          <ul className="flex flex-col">
            {routines.map((routine) => (
              <li
                key={routine.id}
                className="flex min-h-row items-center gap-3 border-b border-border"
              >
                <span className="flex size-target shrink-0 items-center justify-center opacity-60">
                  <RoutineDot color={routine.color} className="size-sticker" />
                </span>
                <span className="truncate text-body text-muted-foreground">{routine.name}</span>
              </li>
            ))}
          </ul>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
