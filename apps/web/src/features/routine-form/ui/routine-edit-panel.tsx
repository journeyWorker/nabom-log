import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useNavigate } from "@tanstack/react-router";
import { sameDays, stickerOn, type RoutineState } from "@nabom/domain";
import { useState } from "react";
import {
  plannedDays,
  useRoutineActions,
  useRoutineData,
  type RoutineData,
} from "~/entities/routine/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { monthOf, todayOf } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { encodeJsonSync, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import {
  Button,
  ConfirmDialog,
  ErrorState,
  LocalWait,
  ReadError,
  showToast,
  Skeleton,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { RoutineFields } from "../model/drafts.ts";
import { RoutineForm, type RoutineMonthSlot } from "./routine-form.tsx";

/**
 * The body of a page that changes one routine, in a `PageShell` (the page of `/routines/$id` and the column of the 할 일
 * tab): its name, color and weekdays, and under the save button `쉬기` (the rest page with this routine already chosen)
 * and `보관` (asks first; the question says when the routine has a sticker on today; what was stuck stays). Nothing is
 * written when nothing changed. `home` is the list a routine that is gone leaves for.
 */
export function RoutineEditPanel({
  id,
  home,
  renderMonth,
}: {
  readonly id: string;
  readonly home: "/routines" | "/someday";
  readonly renderMonth: RoutineMonthSlot;
}) {
  const { data, status, refetch } = useRoutineData(monthOf(todayOf()));
  const navigate = useNavigate();
  const routine = data.routines.find((each) => each.id === id && each.archivedFrom === undefined);
  /* the routine stays on the page while it leaves: an archived one is no longer in the list, and the page is not "gone" for that.
     The read hands out new objects at every render, so a routine is the same one when its fields are the same. */
  const [shown, setShown] = useState(routine);
  if (routine !== undefined && encodeJsonSync(routine) !== encodeJsonSync(shown)) setShown(routine);

  return (
    <Fade face={shown !== undefined ? "routine" : status}>
      {status === "pending" && shown === undefined && <Skeleton className="h-40 w-full" />}
      {status === "error" && shown === undefined && <ReadError onRetry={refetch} />}
      {status === "success" && shown === undefined && (
        <ErrorState
          title={m.routine_gone()}
          detail={m.routine_gone_detail()}
          exit={{
            label: m.routine_gone_back(),
            /* the page is not left in the history: the way back from the list is not this page again */
            onClick: () => void navigate({ to: home, replace: true }),
          }}
        />
      )}
      {shown !== undefined && (
        <RoutineEditor key={shown.id} routine={shown} data={data} renderMonth={renderMonth} />
      )}
    </Fade>
  );
}

function RoutineEditor({
  routine,
  data,
  renderMonth,
}: {
  readonly routine: RoutineState;
  readonly data: RoutineData;
  readonly renderMonth: RoutineMonthSlot;
}) {
  const actions = useRoutineActions();
  const navigate = useNavigate();
  const [archiving, setArchiving] = useState(false);
  const stuckToday = stickerOn(data.world.stickers.values(), routine.id, todayOf()) !== undefined;
  const initial = {
    name: routine.name,
    color: routine.color,
    days: plannedDays(routine),
    anyday: plannedDays(routine).length === 0,
  };
  /* what is changed is kept on the device until it is saved: back, a reload or a closed app does not take it; leaving with it asks first */
  const draft = usePageDraft({
    page: `routine:${routine.id}`,
    schema: RoutineFields,
    initial,
  });
  const { name, color, days, anyday } = draft.value;
  const { leave, ask } = useLeaveAsk({
    changed:
      name !== initial.name ||
      color !== initial.color ||
      anyday !== initial.anyday ||
      !sameDays(days, initial.days),
  });
  let body;
  if (!draft.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    body = (
      <>
        <RoutineForm
          draft={draft}
          renderMonth={renderMonth}
          routineId={routine.id}
          submitLabel={m.common_save()}
          initial={initial}
          onSubmit={(fields) =>
            runBrowser(
              Effect.gen(function* () {
                const days = sameDays(fields.days, initial.days) ? undefined : fields.days;
                const changed =
                  fields.name !== routine.name ||
                  fields.color !== routine.color ||
                  days !== undefined;
                /* a write the device could not keep says so and leaves what was typed where it is */
                if (
                  changed &&
                  !(yield* tryPromise(() =>
                    actions.revise(routine.id, {
                      ...(fields.name === routine.name ? {} : { name: fields.name }),
                      ...(fields.color === routine.color ? {} : { color: fields.color }),
                      ...(days === undefined ? {} : { days }),
                    }),
                  ))
                )
                  return;
                draft.discard();
                leave();
              }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
            )
          }
          extra={
            <div className="flex gap-2">
              {initial.days.length > 0 && (
                <Button
                  variant="outline"
                  size="touch"
                  className="flex-1"
                  onClick={() =>
                    /* the rest takes this page's place: its way back is the day or the list this one was opened from */
                    void navigate({
                      to: "/routines/rest",
                      search: { routine: routine.id },
                      replace: true,
                    })
                  }
                >
                  {m.routine_rest()}
                </Button>
              )}
              <Button
                variant="outline"
                size="touch"
                className="flex-1"
                onClick={() => setArchiving(true)}
              >
                {m.routine_archive()}
              </Button>
            </div>
          }
        />
        <ConfirmDialog
          open={archiving}
          onOpenChange={setArchiving}
          title={m.routine_archive_title({ name: routine.name })}
          detail={(stuckToday ? m.routine_archive_detail_stuck : m.routine_archive_detail)()}
          actions={[
            {
              label: m.routine_archive(),
              onClick: () => {
                const { id, name } = routine;
                /* no undo: the contract has no way to bring an archived routine back */
                void actions.archive(id).then((sent) => {
                  if (sent) showToast({ message: m.routine_archived_toast({ name }) });
                });
                draft.discard();
                leave();
              },
            },
          ]}
          cancelLabel={m.common_cancel()}
        />
        {ask}
      </>
    );
  }
  return <Fade face={draft.ready ? "ready" : "pending"}>{body}</Fade>;
}
