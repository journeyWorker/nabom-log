import { useSearch } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { RoutineMonth } from "~/widgets/day-calendar/index.ts";
import { RoutineAddPanel, RoutineEditPanel } from "~/features/routine-form/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { PageShell } from "~/shared/ui/index.ts";
import type { Pane } from "../model/pane.ts";
import { SomedayEditPage } from "./someday-edit-page.tsx";

/**
 * What the column at the right of the 할 일 tab holds: a to-do's page, a routine's settings, or the form that adds a
 * routine. Each is a page that stands in the column from 600px and is the whole screen under it, the same elements
 * at both, so what was typed in it is still there when the window is folded or unfolded.
 */
export function TodoPane({
  pane,
}: {
  readonly pane: Exclude<Pane, { readonly kind: "place" }>;
}): ReactElement {
  /* a name typed on the 루틴 group's last line opens the form that adds a routine with it */
  const { name } = useSearch({ strict: false });
  switch (pane.kind) {
    case "todo":
      return <SomedayEditPage key={pane.id} id={pane.id} />;
    case "routine":
      return (
        <PageShell
          key={pane.id}
          title={m.routine_form_title_edit()}
          fallback={{ to: "/someday" }}
          placement="side"
          sideLabel={m.routine_form_title_edit()}
          foot
        >
          <RoutineEditPanel
            id={pane.id}
            home="/someday"
            renderMonth={(days, color, routineId) => (
              <RoutineMonth days={days} color={color} routineId={routineId} />
            )}
          />
        </PageShell>
      );
    case "routine-new":
      return (
        /* another name typed on the group's last line is another form: drawn anew, it opens with that name */
        <PageShell
          key={name}
          title={m.routine_add()}
          fallback={{ to: "/someday" }}
          placement="side"
          sideLabel={m.routine_add()}
        >
          <RoutineAddPanel
            name={name}
            renderMonth={(days, color, routineId) => (
              <RoutineMonth days={days} color={color} routineId={routineId} />
            )}
          />
        </PageShell>
      );
  }
}
