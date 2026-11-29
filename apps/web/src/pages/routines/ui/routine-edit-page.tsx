import { RoutineMonth } from "~/widgets/day-calendar/index.ts";
import { RoutineEditPanel } from "~/features/routine-form/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { PageShell } from "~/shared/ui/index.ts";

/** `/routines/$id`: a routine to change, at the address of its id, so it opens again from a reload and from a link. */
export function RoutineEditPage({ id }: { readonly id: string }) {
  return (
    <PageShell title={m.routine_form_title_edit()} fallback={{ to: "/routines" }} foot>
      <RoutineEditPanel
        id={id}
        home="/routines"
        renderMonth={(days, color, routineId) => (
          <RoutineMonth days={days} color={color} routineId={routineId} />
        )}
      />
    </PageShell>
  );
}
