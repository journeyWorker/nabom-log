import { Fade } from "~/shared/ui/motion/index.ts";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { FEEDBACK_TEXT_MAX } from "@nabom/domain";
import type { FeedbackKind } from "~/shared/api/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import {
  Button,
  DraftNote,
  Field,
  FieldLabel,
  Segmented,
  LocalWait,
  TextArea,
  useLeaveAsk,
} from "~/shared/ui/index.ts";
import { useFeedbackForm, type KeptReport } from "../model/use-feedback-form.ts";
import { ContextList } from "./context-list.tsx";

const KINDS = [
  { value: "idea", label: m.feedback_kind_idea },
  { value: "bug", label: m.feedback_kind_bug },
] as const satisfies ReadonlyArray<{ readonly value: FeedbackKind; readonly label: Say }>;

function KeptCard({
  report,
  reasonId,
  onRestore,
  onDismiss,
}: {
  readonly report: KeptReport;
  /** Set on the card whose sentence is the reason the send is off (the form has no sentence of its own then). */
  readonly reasonId: string | undefined;
  readonly onRestore: () => void;
  readonly onDismiss: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-surface bg-selected p-4 text-selected-foreground"
    >
      <p id={reasonId} className="text-label font-medium">
        {m.feedback_too_many()}
      </p>
      <p className="line-clamp-4 whitespace-pre-wrap break-words text-body">{report.text}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="touch" onClick={onRestore}>
          {m.feedback_restore()}
        </Button>
        <Button variant="ghost" size="touch" onClick={onDismiss}>
          {m.common_close()}
        </Button>
      </div>
    </div>
  );
}

/** The words field grows to this many lines and scrolls inside after. */
const WORDS_LINES = 8;
/** From here the field says how long the words are (the last tenth of what is allowed). */
const COUNT_FROM = FEEDBACK_TEXT_MAX * 0.9;

/**
 * Kind, words, send, and what goes along under them, in the `PageShell` of the report's page. The send is the first
 * thing under the words (with the reason it cannot go, and what is true of the connection), so it is on the screen with
 * the keyboard up; what goes along is all there to read, below. The page is left once the server has the report, or the
 * device holds it, and the draft is let go; leaving it with a kind or words not sent asks first (`useLeaveAsk`).
 * `online` is the connection as the browser says it.
 */
export function FeedbackForm({ online }: { readonly online: boolean }) {
  /* the way out after the report is sent is the question's own, which asks nothing: it is set below, once the question is made */
  const sent = useRef<() => void>(() => undefined);
  const form = useFeedbackForm(() => sent.current(), online);
  const { leave, ask } = useLeaveAsk({
    changed: form.ready && (form.kind !== "" || form.text !== ""),
  });
  useLayoutEffect(() => {
    sent.current = leave;
  });
  const kindLabel = useId();
  const limitId = useId();
  const words = useRef<HTMLTextAreaElement>(null);
  /* what the press with no words says is at the words: the focus goes there, where it is to be written */
  useEffect(() => {
    if (form.textError !== undefined) words.current?.focus();
  }, [form.textError]);
  /* a card of words kept for the limit says it too: when one stands, the form's own line is not said twice */
  const kept = form.kept.length > 0;
  let body;
  if (!form.ready) body = <LocalWait className="h-40 w-full" />;
  else {
    body = (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.send();
        }}
        className="flex flex-col gap-5"
      >
        {form.kept.map((report, at) => (
          <KeptCard
            key={report.id}
            report={report}
            reasonId={form.limited && at === 0 ? limitId : undefined}
            onRestore={() => form.restore(report)}
            onDismiss={() => form.dismiss(report)}
          />
        ))}
        {/* nothing is chosen until the person chooses: a chosen one is not un-chosen by pressing it again */}
        <Field className="gap-1">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel id={kindLabel}>{m.feedback_kind_label()}</FieldLabel>
            <DraftNote restored={form.restored} onRevert={form.revert} />
          </div>
          <Segmented
            aria-labelledby={kindLabel}
            value={form.kind === "" ? null : form.kind}
            onValueChange={form.setKind}
            autoFocus
            options={KINDS.map((kind) => ({ value: kind.value, label: kind.label() }))}
          />
        </Field>
        <div className="flex flex-col gap-1">
          <TextArea
            label={m.feedback_text_label()}
            value={form.text}
            onValueChange={form.setText}
            error={form.textError}
            inputRef={words}
            maxLength={FEEDBACK_TEXT_MAX}
            maxLines={WORDS_LINES}
          />
          {/* always there, so the count coming moves nothing: at the right, like the one of a day's line */}
          <p
            role="status"
            className="tabular min-h-4 text-right text-caption text-muted-foreground"
          >
            {form.text.length >= COUNT_FROM &&
              m.record_count({ count: form.text.length, max: FEEDBACK_TEXT_MAX })}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          {form.refusal !== undefined && !(form.limited && kept) && (
            <p id={limitId} role="alert" className="text-label text-destructive">
              {form.refusal === "limit" ? (
                <>
                  {m.feedback_too_many()}
                  <br />
                  {m.feedback_too_many_kept()}
                </>
              ) : (
                m.feedback_not_taken()
              )}
            </p>
          )}
          <Button
            type="submit"
            size="primary"
            className="w-full"
            disabled={form.needKind || form.limited}
            aria-describedby={form.limited ? limitId : undefined}
            pending={form.sending}
          >
            {m.feedback_send()}
          </Button>
          {form.needKind && (
            <p role="status" className="text-center text-label text-muted-foreground">
              {m.feedback_need_kind()}
            </p>
          )}
          {!online && (
            <p role="status" className="text-center text-label text-muted-foreground">
              {m.feedback_offline_note()}
            </p>
          )}
        </div>
        <ContextList context={form.context} />
        {ask}
      </form>
    );
  }
  return <Fade face={form.ready ? "ready" : "pending"}>{body}</Fade>;
}
