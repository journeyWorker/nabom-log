import { useRoutineActions } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { LocalWait, usePageBack } from "~/shared/ui/index.ts";
import { RoutineFields } from "../model/drafts.ts";
import { RoutineForm } from "./routine-form.tsx";

/**
 * The body of a page that adds a routine (its name, color and weekdays), in a `PageShell`: the page of `/routines/new`
 * and the column of the 할 일 tab. Saving puts it last in the list and goes back to where the page was opened from.
 */
export function RoutineAddPanel() {
  const actions = useRoutineActions();
  const leave = usePageBack();
  /* what is typed is kept on the device until the routine is added: back, a reload or a closed app does not take it */
  const draft = usePageDraft({
    page: "routine-new",
    schema: RoutineFields,
    initial: { name: "", color: "green", days: [] },
  });
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;
  return (
    <RoutineForm
      draft={draft}
      submitLabel={m.common_add()}
      onSubmit={async (fields) => {
        /* a write the device could not keep says so and leaves what was typed where it is */
        if (!(await actions.add(fields))) return;
        draft.discard();
        leave();
      }}
    />
  );
}
