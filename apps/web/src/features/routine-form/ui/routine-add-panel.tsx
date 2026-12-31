import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useRoutineActions } from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { LocalWait, useLeaveAsk } from "~/shared/ui/index.ts";
import { RoutineFields } from "../model/drafts.ts";
import { RoutineForm, type RoutineMonthSlot } from "./routine-form.tsx";

/**
 * The body of a page that adds a routine (its name, color and weekdays), in a `PageShell`: the page of `/routines/new`
 * and the column of the 할 일 tab (`name`: a name typed on the 루틴 group's last line, which the form opens with). Saving puts it last in the list and goes back to where the page was opened from.
 * A name is read as the form opens: a host that can be handed another one draws it anew (the column, keyed by it).
 */
export function RoutineAddPanel({
  name,
  renderMonth,
}: {
  readonly name?: string | undefined;
  readonly renderMonth: RoutineMonthSlot;
}) {
  const actions = useRoutineActions();
  /* what is typed is kept on the device until the routine is added: back, a reload or a closed app does not take it, and leaving with it asks first; a name typed in the group's line is the name, over a draft of an earlier visit */
  const draft = usePageDraft({
    page: "routine-new",
    schema: RoutineFields,
    initial: { name: "", color: "green", days: [], anyday: false },
    handed: name === undefined ? undefined : { name },
  });
  const typed = draft.value;
  const { leave, ask } = useLeaveAsk({
    changed:
      draft.ready &&
      (typed.name !== (name ?? "") ||
        typed.color !== "green" ||
        typed.days.length > 0 ||
        typed.anyday),
  });
  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    body = (
      <>
        <RoutineForm
          draft={draft}
          renderMonth={renderMonth}
          submitLabel={m.common_add()}
          onSubmit={(fields) =>
            runBrowser(
              Effect.gen(function* () {
                /* a write the device could not keep says so and leaves what was typed where it is */
                if (!(yield* tryPromise(() => actions.add(fields)))) return;
                draft.discard();
                leave();
              }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
            )
          }
        />
        {ask}
      </>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
