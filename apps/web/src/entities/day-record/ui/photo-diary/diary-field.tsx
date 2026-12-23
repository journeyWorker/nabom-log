import { Fade } from "~/shared/ui/motion/index.ts";
import { DIARY_MAX } from "@nabom/domain";
import { useAutosavedText } from "../../model/use-autosave.ts";
import { useRecordActions } from "../../model/use-record-actions.ts";
import { FieldFoot } from "../field-foot.tsx";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { textDraftKey } from "~/shared/outbox/index.ts";
import { LocalWait, TextArea } from "~/shared/ui/index.ts";

/**
 * The diary of the day, whole, up to 10000 characters. Typing writes nothing to the server: the text is kept on the
 * device as it is typed (a draft under the person who wrote it) and saved once when the typing has rested for 1.5
 * seconds or the screen is closed; every save is one more version in the journal, and the last one is what the day
 * shows. A text of blanks takes the diary away. What is typed stays in the field whatever the server says, and under
 * it is said that it is not up yet, was refused or is saved.
 */
export function DiaryField({
  date,
  held,
  online,
}: {
  readonly date: LocalDate;
  readonly held: string | undefined;
  readonly online: boolean;
}) {
  const actions = useRecordActions();
  const field = useAutosavedText({
    held,
    max: DIARY_MAX,
    save: (text) => actions.writeDiary(date, text),
    draftKey: textDraftKey("diary", date),
  });
  let body;
  if (!field.ready) body = <LocalWait className="h-36 w-full rounded-control" />;
  else {
    body = (
      <div ref={field.frame} onBlur={field.onBlur} className="flex flex-col gap-1">
        <TextArea
          label={m.record_diary_label()}
          value={field.text}
          onValueChange={field.onChange}
          maxLength={DIARY_MAX}
          large
        />
        <FieldFoot
          kind="diary"
          date={date}
          text={field.text}
          typing={field.typing}
          online={online}
          max={DIARY_MAX}
        />
      </div>
    );
  }
  return <Fade face={field.ready ? "ready" : "pending"}>{body}</Fade>;
}
