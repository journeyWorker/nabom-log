import { useEffect, useRef, useState } from "react";
import { useScheduleActions } from "~/entities/plan-item/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { usePageDraft } from "~/shared/outbox/index.ts";
import { Button, DraftLine, LocalWait, TextField } from "~/shared/ui/index.ts";
import { SomedayAddFields } from "../model/drafts.ts";

/**
 * `언젠가 추가` as a line of the list: the place of the button turns into a field and `추가`. Enter or `추가` writes the
 * plan (a title, no date, `할 일`) and closes the line; Esc, or a press outside the line, closes it with nothing
 * written. A title that is empty says so under the field and the line stays. What is typed is kept on the device as a
 * draft (`page:someday-add`): a press outside, going to another page or a reload keep it for the next time the line is
 * opened; adding the plan and Esc (the line's own way of saying never mind) clear it.
 */
export function SomedayAddLine({ onDone }: { readonly onDone: () => void }) {
  const { addToSomeday } = useScheduleActions();
  const draft = usePageDraft({
    page: "someday-add",
    schema: SomedayAddFields,
    initial: { title: "" },
  });
  const { title } = draft.value;
  const [error, setError] = useState<string | undefined>(undefined);
  const line = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const outside = (event: PointerEvent): void => {
      if (event.target instanceof Node && line.current?.contains(event.target) === false) onDone();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onDone]);

  /* the sentence under the field takes room the keyboard may be over: the line is kept in view, above the tab bar */
  useEffect(() => {
    if (error !== undefined) line.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const add = async (): Promise<void> => {
    const trimmed = title.trim();
    if (trimmed === "" || trimmed.length > 100) return setError(m.errors_title_required());
    if (await addToSomeday({ title: trimmed, category: "todo" })) {
      draft.discard();
      onDone();
    }
  };

  return (
    <>
      <DraftLine restored={draft.restored} onRevert={draft.revert} />
      <form
        ref={line}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          draft.discard();
          onDone();
        }}
        className="flex scroll-mb-tabbar items-start gap-2 py-2"
      >
        {draft.ready ? (
          <TextField
            label={m.someday_title_label()}
            hideLabel
            value={title}
            onValueChange={(next) => {
              draft.patch({ title: next });
              setError(undefined);
            }}
            error={error}
            maxLength={100}
            className="min-w-0 flex-1"
            autoFocus
          />
        ) : (
          <LocalWait className="h-target min-w-0 flex-1" />
        )}
        <Button type="submit" size="touch">
          {m.common_add()}
        </Button>
      </form>
    </>
  );
}
