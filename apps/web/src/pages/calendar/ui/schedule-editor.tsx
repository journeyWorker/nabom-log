import { useCellWeather } from "~/features/weather/index.ts";
import { spanDays } from "@nabom/domain";
import { useId, useMemo, useState } from "react";
import {
  CategoryPicker,
  MemoField,
  useChildren,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import type { PlanItem } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { tiltOf } from "~/shared/ui/motion/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  BottomSheet,
  Button,
  DatePicker,
  DraftNote,
  DrawerTitle,
  Input,
  LocalWait,
  PageFoot,
  usePageBack,
} from "~/shared/ui/index.ts";
import { entryIdOf } from "../model/address.ts";
import {
  changeOf,
  fieldsOf,
  isChanged,
  problemsOf,
  ScheduleFields,
  TITLE_MAX,
} from "../model/schedule-fields.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { DeleteDialogs } from "./delete-dialogs.tsx";
import { PickRow } from "./pick-row.tsx";
import { canRepeat, RepeatRow } from "./repeat-row.tsx";
import { ToggleMark } from "./row-mark.tsx";
import { ScheduleActions } from "./schedule-actions.tsx";
import { PlaceFields } from "./place-fields.tsx";
import { Tile, Tiles } from "./tile.tsx";
import { TimeAdjustSheet } from "./time-adjust-sheet.tsx";
import { TimeRows } from "./time-rows.tsx";
import { TodosSection } from "./todos-section.tsx";

/** The time sheet's preview of the axis: nothing here, the day's axis is not on this page. */
const NO_PREVIEW = (): void => undefined;

const nowMinutes = (): number => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

/**
 * The page of a plan, to change it: a title, the day, when (all day, a time, or several days), a repeat (a row that
 * opens its sheet: every month on a day), a category and a note; under them `미루기` and `삭제`, and in the bar fixed at
 * the foot `저장`. The three buttons are in the same places whatever is typed: they are enabled or not. What is typed is
 * kept on the device while it is typed (`usePageDraft`). A plan is made on the day's axis or in its line with a title and
 * nothing else (D47); what else it has is put in here (D57).
 */
export function ScheduleEditor({
  entry,
  heldId,
  onHold,
}: {
  readonly entry: Entry;
  /** The to-do held to be put on the axis (from 600px). */
  readonly heldId?: string | undefined;
  readonly onHold?: ((items: ReadonlyArray<PlanItem>) => void) | undefined;
}) {
  const kids = useChildren(entry.childKey);
  const actions = useScheduleActions();
  const leave = usePageBack();
  const first = useMemo(() => fieldsOf(entry), [entry]);
  const draft = usePageDraft({
    page: `schedule:${entry.on}:${entryIdOf(entry)}`,
    schema: ScheduleFields,
    initial: first,
  });
  const fields = draft.value;
  const [dateOpen, setDateOpen] = useState(false);
  const marks = useCellWeather();
  const [deferring, setDeferring] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const formId = useId();

  const today = todayOf();
  const problems = problemsOf(fields);
  const changed = isChanged(fields, first);
  /* an open plan whose day is past keeps its day (it is postponed); a done one cannot be put on another */
  const past = entry.state === "open" && entry.on < today;
  const dateLocked = past || entry.state === "done";
  /* a plan at a time has its start and end rows open `시간 맞추기`: for a plan that is done it is the time it really took (`actual`), for the others the time planned */
  const timeSet =
    entry.when?.kind === "timed"
      ? { actual: entry.state === "done" ? entry.actual : undefined }
      : undefined;
  const savable = changed && !problems.title && !problems.end && !problems.endOn;

  const setOn = (next: LocalDate): void => {
    /* a plan over several days keeps its length when it is put on another day */
    draft.patch({
      on: next,
      ...(fields.endOn === "" ? {} : { endOn: addDays(next, spanDays(fields.on, fields.endOn)) }),
    });
  };

  const save = async (): Promise<void> => {
    if (!savable || saving) return;
    /* the button waits while the device keeps the write, and the form with it (`Button pending`, `lib/form-lock.ts`) */
    setSaving(true);
    /* a write the device could not keep (its storage is full) says so and leaves what was typed where it is */
    const kept =
      entry.ref.kind === "item" && (await actions.update(entry.ref.id, changeOf(fields, first)));
    if (!kept) {
      setSaving(false);
      return;
    }
    draft.discard();
    leave();
  };

  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  return (
    <>
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="flex flex-col gap-group"
      >
        <div className="flex flex-col gap-1">
          <Tiles>
            <Tile className="flex items-center">
              <ToggleMark
                entry={entry}
                tilt={tiltOf(entry.key)}
                stick={false}
                onToggle={() => void actions.toggle(entry)}
              />
              <Input
                aria-label={m.day_title_label()}
                autoComplete="off"
                value={fields.title}
                maxLength={TITLE_MAX}
                onChange={(event) => draft.patch({ title: event.target.value })}
                className="h-14 min-h-0 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 pr-4 text-title font-bold shadow-none focus-visible:border-0 focus-visible:ring-0 md:text-xl"
              />
            </Tile>
          </Tiles>
          <div className="flex justify-end">
            <DraftNote restored={draft.restored} onRevert={draft.revert} />
          </div>
        </div>
        <Tiles>
          <Tile>
            <PickRow
              label={m.day_date_label()}
              value={formatFullDate(fields.on)}
              locked={dateLocked}
              onPress={() => setDateOpen(true)}
            />
            {dateLocked && (
              <p className="px-4 pb-2 text-caption text-muted-foreground">
                {past ? m.day_date_locked() : m.day_date_locked_done()}
              </p>
            )}
          </Tile>
          <TimeRows
            fields={fields}
            problems={problems}
            actual={timeSet?.actual}
            onAdjust={timeSet === undefined ? undefined : () => setAdjusting(true)}
            onPatch={draft.patch}
          />
          {canRepeat(entry) && <RepeatRow entry={entry} locked={changed} />}
        </Tiles>
        <PlaceFields fields={fields} onPatch={draft.patch} />
        <TodosSection entry={entry} heldId={heldId} onHold={onHold} />
        <Tiles>
          <Tile className="p-3">
            <MemoField value={fields.memo} onChange={(next) => draft.patch({ memo: next })} />
          </Tile>
          <Tile className="px-4 py-3">
            <CategoryPicker
              value={fields.category}
              onChange={(next) => draft.patch({ category: next })}
            />
          </Tile>
        </Tiles>
        <ScheduleActions
          canPostpone={entry.state === "open"}
          placeHeld={entry.state === "done"}
          onPostpone={() => setDeferring(true)}
          onDelete={() => setAsking(true)}
        />
      </form>
      <TimeAdjustSheet
        entry={adjusting && timeSet !== undefined ? entry : undefined}
        now={entry.on === today ? nowMinutes() : undefined}
        onPreview={NO_PREVIEW}
        onClose={() => setAdjusting(false)}
        onSaved={
          entry.state === "done"
            ? undefined
            : (time) => draft.patch({ start: time.start, end: time.end })
        }
      />

      <PageFoot>
        <div className="flex flex-col gap-1">
          {/* the place of the reason is held: the bar is the same height whether it says one or not */}
          <p role="status" className="h-5 text-center text-label text-destructive">
            {problems.title ? m.errors_title_required() : ""}
          </p>
          {/* the button is in the bar, outside the form's place in the tree, and the form's own (`form`): its wait locks the form */}
          <Button type="submit" form={formId} size="primary" disabled={!savable} pending={saving}>
            {m.common_save()}
          </Button>
        </div>
      </PageFoot>

      <BottomSheet open={dateOpen} onOpenChange={setDateOpen}>
        <div className="flex flex-col gap-3">
          <DrawerTitle className="text-title font-bold">{m.day_date_label()}</DrawerTitle>
          <DatePicker
            marks={marks}
            min={first.on < today ? first.on : today}
            initialMonth={monthOf(fields.on)}
            onSelect={(next) => {
              setOn(next);
              setDateOpen(false);
            }}
          />
        </div>
      </BottomSheet>
      <DeferSheet
        target={deferring ? { title: entry.title, on: entry.on } : undefined}
        onClose={() => setDeferring(false)}
        onChoose={async (to) => {
          setDeferring(false);
          if (!(await actions.postpone(entry, to))) return;
          draft.discard();
          leave();
        }}
      />
      <DeleteDialogs
        entry={entry}
        childCount={kids.items?.filter((item) => item.placement.kind === "someday").length ?? 0}
        open={asking}
        onOpenChange={setAsking}
        onDelete={async () => {
          if (entry.ref.kind !== "item" || !(await actions.remove(entry.ref.id))) return;
          draft.discard();
          leave();
        }}
      />
    </>
  );
}
