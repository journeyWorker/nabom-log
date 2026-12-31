import { Effect } from "effect";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  categoryName,
  chainEndOf,
  datedEntries,
  endDay,
  MemoLinks,
  useScheduleActions,
  type ChainEnd,
  type Entry,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatClockRange } from "~/shared/lib/clock.ts";
import { formatFullDate, formatShort, type LocalDate } from "~/shared/lib/dates.ts";
import { openDayAnew } from "~/shared/lib/day-place.ts";
import { encodeJsonSync, runBrowser, tryPromise } from "~/shared/runtime/index.ts";
import { IconTrash } from "~/shared/ui/art/index.ts";
import {
  Button,
  ErrorState,
  PageShell,
  ReadError,
  Skeleton,
  useStaleMark,
  usePageBack,
} from "~/shared/ui/index.ts";
import { useOnline } from "~/widgets/app-shell/index.ts";
import { dayAddress, entryAt } from "../model/address.ts";
import { useDayPlan } from "../model/use-day-plan.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { DeleteDialogs } from "./delete-dialogs.tsx";
import { ScheduleEditor } from "./schedule-editor.tsx";
import { TodosSection } from "./todos-section.tsx";

/**
 * `/day/$date/items/$id`: one row of a day (a plan, or an occurrence of a rule). A plan is the page of a plan
 * (`ScheduleEditor`: the fields to change, `미루기`, `삭제`, `저장`); a rule's occurrence, and a plan that was postponed,
 * are read and can be postponed or deleted (an occurrence is deleted and made again, a postponement is taken back).
 */
export function EntryDetailPage({
  date,
  id,
  heldId,
  onHold,
}: {
  readonly date: LocalDate;
  readonly id: string;
  /** The to-do held to be put on the day's axis (from 600px). */
  readonly heldId?: string | undefined;
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  return (
    <PageShell
      title={m.day_form_title_edit()}
      fallback={dayAddress(date)}
      foot
      placement="side"
      sideLabel={m.day_side_label()}
    >
      <EntryLoader date={date} id={id} heldId={heldId} onHold={onHold} />
    </PageShell>
  );
}

function EntryLoader({
  date,
  id,
  heldId,
  onHold,
}: {
  readonly date: LocalDate;
  readonly id: string;
  readonly heldId?: string | undefined;
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  const online = useOnline();
  const navigate = useNavigate();
  const plan = useDayPlan(date, online);
  const { result } = plan;
  useStaleMark(plan.lastSeen);
  const entry = useMemo(
    () => entryAt(datedEntries(result.snapshot), date, id),
    [result.snapshot, date, id],
  );
  /* the row stays on the page while it leaves: a deleted row is no longer in the read, and the page is not "gone" for that.
     The read hands out new objects at every render, so a row is the same row when its fields are the same. */
  const [shown, setShown] = useState(entry);
  if (entry !== undefined && encodeJsonSync(entry) !== encodeJsonSync(shown)) setShown(entry);
  const end = shown === undefined ? undefined : chainEndOf(result.snapshot, shown);

  return (
    <Fade
      face={
        plan.unreachable
          ? "error"
          : result.status === "pending"
            ? "pending"
            : shown === undefined
              ? "missing"
              : "entry"
      }
    >
      {plan.unreachable && <ReadError onRetry={plan.refetch} />}
      {result.status === "pending" && !plan.unreachable && <Skeleton className="h-40 w-full" />}
      {result.status === "success" &&
        (shown === undefined ? (
          <ErrorState
            title={m.day_gone()}
            detail={m.day_gone_detail()}
            exit={{
              label: m.day_gone_back(),
              /* the page is not left in the history: the way back from the day is not this page again */
              onClick: () => void navigate({ ...dayAddress(date), replace: true }),
            }}
          />
        ) : (
          <EntryDetail key={shown.key} entry={shown} end={end} heldId={heldId} onHold={onHold} />
        ))}
    </Fade>
  );
}

function EntryDetail({
  entry,
  end,
  heldId,
  onHold,
}: {
  readonly entry: Entry;
  readonly end: ChainEnd | undefined;
  readonly heldId?: string | undefined;
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  /* a rule's occurrence is not edited: it is deleted and made again; a postponed plan is the trace of one */
  return entry.state !== "postponed" && !entry.recurring ? (
    <ScheduleEditor entry={entry} heldId={heldId} onHold={onHold} />
  ) : (
    <FixedEntry entry={entry} end={end} heldId={heldId} onHold={onHold} />
  );
}

/** What a row says of its time and its note, to read. */
function EntryFacts({ entry }: { readonly entry: Entry }) {
  return (
    <>
      {entry.when?.kind === "timed" && (
        <p className="tabular text-label text-muted-foreground">
          {formatClockRange(entry.when.start, entry.when.end)}
        </p>
      )}
      {entry.place !== undefined && <p className="break-words text-body">{entry.place.text}</p>}
      {entry.memo !== undefined && (
        <>
          <p className="whitespace-pre-line break-words text-body">{entry.memo}</p>
          <MemoLinks text={entry.memo} />
        </>
      )}
    </>
  );
}

function FixedEntry({
  entry,
  end,
  heldId,
  onHold,
}: {
  readonly entry: Entry;
  readonly end: ChainEnd | undefined;
  readonly heldId?: string | undefined;
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  const actions = useScheduleActions();
  const navigate = useNavigate();
  const leave = usePageBack();
  const [deferring, setDeferring] = useState(false);
  const [asking, setAsking] = useState(false);
  const endedOn = end !== undefined ? endDay(end) : undefined;
  const blocked = end !== undefined && end.outcome === "done";

  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-title font-bold">{entry.title}</h2>
        <p className="text-label text-muted-foreground">
          {categoryName(entry.category)} · {formatFullDate(entry.on)}
        </p>
      </div>
      <EntryFacts entry={entry} />
      {entry.state !== "postponed" && (
        <TodosSection entry={entry} heldId={heldId} onHold={onHold} />
      )}
      {entry.state === "open" && (
        <Button variant="outline" size="touch" onClick={() => setDeferring(true)}>
          {m.day_postpone()}
        </Button>
      )}
      {entry.state === "postponed" && !blocked && (
        <Button
          variant="outline"
          size="touch"
          onClick={() =>
            void runBrowser(
              Effect.gen(function* () {
                if (yield* tryPromise(() => actions.cancelPostpone(entry))) leave();
              }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
            )
          }
        >
          {m.day_cancel_postpone()}
        </Button>
      )}
      {blocked && (
        <div className="flex flex-col gap-2">
          <p className="text-label text-muted-foreground">
            {endedOn !== undefined
              ? m.day_cannot_cancel({ date: formatShort(endedOn) })
              : m.day_cannot_cancel_someday()}
          </p>
          {endedOn !== undefined && (
            <Button
              variant="outline"
              size="touch"
              onClick={() => {
                openDayAnew(endedOn);
                void navigate({
                  to: "/day/$date",
                  params: { date: endedOn },
                  replace: true,
                });
              }}
            >
              {m.day_view_date({ date: formatShort(endedOn) })}
            </Button>
          )}
        </div>
      )}
      <Button variant="destructive-text" size="touch" onClick={() => setAsking(true)}>
        <IconTrash size={20} />
        {m.common_delete()}
      </Button>

      <DeferSheet
        target={deferring ? { title: entry.title, on: entry.on } : undefined}
        onClose={() => setDeferring(false)}
        onChoose={(to) =>
          void runBrowser(
            Effect.gen(function* () {
              setDeferring(false);
              if (!(yield* tryPromise(() => actions.postpone(entry, to)))) return;
              leave();
            }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
          )
        }
      />
      <DeleteDialogs
        entry={entry}
        open={asking}
        onOpenChange={setAsking}
        onDelete={(scope) =>
          runBrowser(
            Effect.gen(function* () {
              const { ref } = entry;
              let removed = false;
              if (scope === "series" && ref.kind === "occurrence") {
                const { seriesId } = ref;
                removed = yield* tryPromise(() => actions.removeSeries(seriesId));
              } else if (scope === "thisOnly") {
                removed = yield* tryPromise(() => actions.excludeOccurrence(entry));
              } else if (ref.kind === "item") {
                const { id } = ref;
                removed = yield* tryPromise(() => actions.remove(id));
              }
              if (!removed) return;
              leave();
            }).pipe(Effect.catchTag("BrowserOperationError", ({ cause }) => Effect.die(cause))),
          )
        }
      />
    </>
  );
}
