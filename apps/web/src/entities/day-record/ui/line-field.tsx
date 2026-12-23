import { LINE_MAX } from "@nabom/domain";
import { useAutosavedText } from "../model/use-autosave.ts";
import { useRecordActions } from "../model/use-record-actions.ts";
import { FieldFoot } from "./field-foot.tsx";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { m } from "~/shared/i18n/index.ts";
import { textDraftKey } from "~/shared/outbox/index.ts";
import { TextField } from "~/shared/ui/index.ts";

/**
 * The foot under the field keeps its own room (nothing moves when a word comes into it) inside the space the next
 * section leaves above its title, so the field is 40px from that title and not 60 (`-mb-5` is the foot and its gap).
 * The one line of the day: up to 100 characters, no line break. It saves once when the typing has rested for 1.5
 * seconds, the focus leaves it, or the screen is closed. What is typed stays in the field whatever the server says; under the field it is
 * said that the text is not up yet (no connection) or was refused, that it is saved, and when it is as long as it
 * may be.
 */
export function LineField({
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
    max: LINE_MAX,
    singleLine: true,
    save: (text) => actions.writeLine(date, text),
    draftKey: textDraftKey("line", date),
  });
  return (
    <div ref={field.frame} onBlur={field.onBlur} className="-mb-5 flex flex-col gap-1">
      <TextField
        label={m.record_line_label()}
        value={field.text}
        onValueChange={field.onChange}
        maxLength={LINE_MAX}
      />
      <FieldFoot
        kind="line"
        date={date}
        text={field.text}
        typing={field.typing}
        online={online}
        max={LINE_MAX}
      />
    </div>
  );
}
