import { spanDays } from "@nabom/domain";
import { useId, useMemo, useState } from "react";
import {
  CategoryPicker,
  MemoField,
  useScheduleActions,
  type Entry,
} from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { addDays, formatFullDate, monthOf, todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  BottomSheet,
  Button,
  DatePicker,
  DraftNote,
  DrawerTitle,
  LocalWait,
  PageFoot,
  TextField,
  usePageBack,
} from "~/shared/ui/index.ts";
import { entryIdOf } from "../model/address.ts";
import {
  changeOf,
  fieldsOf,
  isChanged,
  newFields,
  problemsOf,
  ScheduleFields,
  TITLE_MAX,
  whenOf,
} from "../model/schedule-fields.ts";
import { DeferSheet } from "./defer-sheet.tsx";
import { DeleteDialogs } from "./delete-dialogs.tsx";
import { PickRow } from "./pick-row.tsx";
import { RepeatFields } from "./repeat-fields.tsx";
import { ScheduleActions } from "./schedule-actions.tsx";
import { TimeRows } from "./time-rows.tsx";

/**
 * The page of a plan, to add one (`entry` left out: on `date`) or to change one: a title, the day, when (all day, a
 * time, or several days), a repeat (a new plan only), a category and a note; under them `미루기` and `삭제`, and in the
 * bar fixed at the foot `저장`. The three buttons are in the same places whatever is typed: they are enabled or not.
 * What is typed is kept on the device while it is typed (`usePageDraft`).
 */
export function ScheduleEditor({
  date,
  entry,
}: {
  readonly date: LocalDate;
  readonly entry?: Entry;
}) {
  const actions = useScheduleActions();
  const leave = usePageBack();
  const first = useMemo(
    () => (entry === undefined ? newFields(date) : fieldsOf(entry)),
    [entry, date],
  );
  const draft = usePageDraft({
    page: entry === undefined ? `schedule-new:${date}` : `schedule:${entry.on}:${entryIdOf(entry)}`,
    schema: ScheduleFields,
    initial: first,
  });
  const fields = draft.value;
  const [dateOpen, setDateOpen] = useState(false);
  const [deferring, setDeferring] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const formId = useId();

  const today = todayOf();
  const problems = problemsOf(fields);
  const changed = isChanged(fields, first);
  /* an open plan whose day is past keeps its day (it is postponed); a done one cannot be put on another */
  const past = entry !== undefined && entry.state === "open" && entry.on < today;
  const dateLocked = past || entry?.state === "done";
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
    const title = fields.title.trim();
    const { category, memo, timed, start, end, day, repeat } = fields;
    /* the button waits while the device keeps the write, and the form with it (`Button pending`, `lib/form-lock.ts`) */
    setSaving(true);
    /* a write the device could not keep (its storage is full) says so and leaves what was typed where it is */
    const kept =
      entry !== undefined
        ? entry.ref.kind === "item" && (await actions.update(entry.ref.id, changeOf(fields, first)))
        : repeat
          ? await actions.addRepeating({
              title,
              category,
              byMonthDay: Number(day),
              start: fields.on,
              memo,
              ...(timed ? { when: { kind: "timed", start, ...(end === "" ? {} : { end }) } } : {}),
            })
          : await actions.add({ title, category, on: fields.on, when: whenOf(fields), memo });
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
        className="flex flex-col gap-4"
      >
        <TextField
          label={m.day_title_label()}
          note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
          value={fields.title}
          onValueChange={(next) => draft.patch({ title: next })}
          maxLength={TITLE_MAX}
          autoFocus={entry === undefined && fields.title === ""}
        />
        <div className="flex flex-col">
          <PickRow
            label={m.day_date_label()}
            value={formatFullDate(fields.on)}
            locked={dateLocked}
            onPress={() => setDateOpen(true)}
          />
          {past && <p className="pt-1 text-caption text-muted-foreground">{m.day_date_locked()}</p>}
        </div>
        <TimeRows fields={fields} problems={problems} onPatch={draft.patch} />
        {entry === undefined && <RepeatFields fields={fields} onPatch={draft.patch} />}
        <CategoryPicker
          value={fields.category}
          onChange={(next) => draft.patch({ category: next })}
        />
        <MemoField value={fields.memo} onChange={(next) => draft.patch({ memo: next })} />
        {entry !== undefined && (
          <ScheduleActions
            canPostpone={entry.state === "open"}
            placeHeld={entry.state === "done"}
            onPostpone={() => setDeferring(true)}
            onDelete={() => setAsking(true)}
          />
        )}
      </form>

      <PageFoot>
        <div className="flex flex-col gap-1">
          {/* the place of the reason is held: the bar is the same height whether it says one or not */}
          <p role="status" className="h-5 text-center text-label text-destructive">
            {problems.title && (entry !== undefined || changed) ? m.errors_title_required() : ""}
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
            min={first.on < today ? first.on : today}
            initialMonth={monthOf(fields.on)}
            onSelect={(next) => {
              setOn(next);
              setDateOpen(false);
            }}
          />
        </div>
      </BottomSheet>
      {entry !== undefined && (
        <>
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
            open={asking}
            onOpenChange={setAsking}
            onDelete={async () => {
              if (entry.ref.kind !== "item" || !(await actions.remove(entry.ref.id))) return;
              draft.discard();
              leave();
            }}
          />
        </>
      )}
    </>
  );
}
