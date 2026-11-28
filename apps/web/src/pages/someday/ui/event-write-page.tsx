import { useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { formatShortWeekday } from "~/shared/lib/dates.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import {
  DatePicker,
  DraftNote,
  LocalWait,
  PageShell,
  showToast,
  TextField,
  usePageBack,
} from "~/shared/ui/index.ts";
import { WriteFields } from "../model/drafts.ts";

/** `이벤트 적기` (`/someday/write/event`): a title, and the day pressed in the month that is open: the event is made on that day. */
export function EventWritePage() {
  return (
    <PageShell title={m.someday_write_event()} fallback={{ to: "/someday" }}>
      <EventForm />
    </PageShell>
  );
}

function EventForm() {
  const { add } = useScheduleActions();
  const leave = usePageBack();
  /* what is typed is kept on the device until the event is made: back, a reload or a fold does not take it */
  const draft = usePageDraft({ page: "write-event", schema: WriteFields, initial: { title: "" } });
  const [error, setError] = useState<string | undefined>(undefined);
  const [waiting, setWaiting] = useState(false);
  if (!draft.ready) return <LocalWait className="h-40 w-full" />;

  const make = async (on: string): Promise<void> => {
    const title = draft.value.title.trim();
    if (title === "") return setError(m.errors_title_required());
    if (waiting) return;
    setWaiting(true);
    const kept = await add({ title, category: "anniversary", on });
    setWaiting(false);
    if (!kept) return;
    draft.discard();
    showToast({ message: m.someday_wrote_toast({ when: formatShortWeekday(on) }) });
    leave();
  };

  return (
    <>
      <TextField
        label={m.someday_title_label()}
        note={<DraftNote restored={draft.restored} onRevert={draft.revert} />}
        value={draft.value.title}
        onValueChange={(next) => {
          draft.patch({ title: next });
          setError(undefined);
        }}
        error={error}
        maxLength={100}
        autoFocus
      />
      <fieldset disabled={waiting} className="contents">
        <DatePicker onSelect={(date) => void make(date)} />
      </fieldset>
    </>
  );
}
