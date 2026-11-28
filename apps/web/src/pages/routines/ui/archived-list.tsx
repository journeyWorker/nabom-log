import type { RoutineState } from "@nabom/domain";
import { useState } from "react";
import { RoutineDot } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { Pressable } from "~/shared/ui/index.ts";
import { Collapse } from "~/shared/ui/motion/index.ts";

/**
 * `보관한 루틴 N개`, closed until it is opened: the routines that were archived, to read. Nothing here brings one back
 * (the contract has no such operation), so a row is not pressable.
 */
export function ArchivedList({ routines }: { readonly routines: ReadonlyArray<RoutineState> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col">
      <Pressable
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-row items-center gap-1 self-start rounded-chip text-label text-muted-foreground"
      >
        {m.routine_archived_list({ count: routines.length })}
        <span className="text-primary-text">{open ? m.common_fold() : m.common_show()}</span>
      </Pressable>
      <Collapse show={open}>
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
      </Collapse>
    </div>
  );
}
