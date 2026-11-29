import { RoutineMonth } from "~/widgets/day-calendar/index.ts";
import { RoutineAddPanel } from "~/features/routine-form/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { PageShell } from "~/shared/ui/index.ts";

/** `/routines/new`: a routine to add, from a day's page or from 루틴 관리. */
export function RoutineAddPage() {
  return (
    <PageShell title={m.routine_add()} fallback={{ to: "/routines" }}>
      <RoutineAddPanel
        renderMonth={(days, color, routineId) => (
          <RoutineMonth days={days} color={color} routineId={routineId} />
        )}
      />
    </PageShell>
  );
}
