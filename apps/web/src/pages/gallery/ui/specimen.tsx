import type { ReactNode } from "react";
import { SectionTitle } from "~/shared/ui/index.ts";

/*
 * The gallery is a tool of the dev server, not a screen of the product: its words are for the people who make the
 * app (English, no catalog), and none of it is in the build (`routes/dev.gallery.tsx`).
 */

/** The states of a part that is pressed (docs/design/ds-v2/components.md 5). */
export const STATES = [
  "default",
  "pressed",
  "focus",
  "disabled",
  "pending",
  "selected",
  "error",
] as const;
export type StateName = (typeof STATES)[number];

/**
 * The classes a state puts on a part, written out so that a state that needs a finger or the keyboard can be looked at
 * still: they are the part's own `active:` and `focus-visible:` faces, not a second drawing of them.
 */
export const FORCED = {
  focusRing: "border-ring ring-[3px] ring-ring/50",
  focusInset: "ring-2 ring-ring ring-inset",
} as const;

/** One part in all its states: a name, then a cell for each state (a state a part does not have is left as a dash). */
export function Specimen({
  name,
  note,
  cells,
}: {
  readonly name: string;
  readonly note?: string;
  readonly cells: Partial<Record<StateName, ReactNode>>;
}) {
  return (
    <section aria-label={name} className="flex flex-col gap-3 border-t border-border py-4">
      <div className="flex flex-col gap-1 px-margin">
        <SectionTitle>{name}</SectionTitle>
        {note !== undefined && <p className="text-caption text-muted-foreground">{note}</p>}
      </div>
      <div
        className={`grid gap-x-3 gap-y-3 px-margin ${Object.keys(cells).length === 1 ? "grid-cols-1" : "grid-cols-2"}`}
      >
        {STATES.map((state) =>
          cells[state] === undefined ? null : (
            <div key={state} className="flex min-w-0 flex-col gap-1">
              <p className="text-caption text-muted-foreground">{state}</p>
              {cells[state]}
            </div>
          ),
        )}
      </div>
    </section>
  );
}

/** A part that stands at the full width of the screen (a row of a list) in its own box. */
export function Wide({
  name,
  note,
  cells,
}: {
  readonly name: string;
  readonly note?: string;
  readonly cells: Partial<Record<StateName, ReactNode>>;
}) {
  return (
    <section aria-label={name} className="flex flex-col gap-3 border-t border-border py-4">
      <div className="flex flex-col gap-1 px-margin">
        <SectionTitle>{name}</SectionTitle>
        {note !== undefined && <p className="text-caption text-muted-foreground">{note}</p>}
      </div>
      <div className="flex flex-col">
        {STATES.map((state) =>
          cells[state] === undefined ? null : (
            <div key={state} className="flex flex-col">
              <p className="px-margin pt-2 text-caption text-muted-foreground">{state}</p>
              <div className="border-b border-border">{cells[state]}</div>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
