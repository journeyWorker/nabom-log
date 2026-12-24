import { AnimatePresence, motion } from "motion/react";
import { useFieldNote } from "../model/use-field-note.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import type { DayText } from "~/shared/outbox/index.ts";
import { useReducedMotion } from "~/shared/ui/motion/index.ts";

/**
 * The line under a text field of a day, always there so what comes and goes in it moves nothing: at the left what is
 * true of the text (it was refused, it is not up yet while there is no connection), at the right `저장했어요` for two
 * seconds after a save and `100/100` while the text is as long as it may be. The text itself stays in the field
 * whatever is said here. The two halves are one live region, which reads only what changed in it.
 */
export function FieldFoot({
  kind,
  date,
  text,
  typing,
  online,
  max,
}: {
  readonly kind: DayText;
  readonly date: LocalDate;
  readonly text: string;
  readonly typing: boolean;
  readonly online: boolean;
  readonly max: number;
}) {
  const { note, saved } = useFieldNote({ kind, date, text, typing, online });
  const reduce = useReducedMotion();
  return (
    <div
      role="status"
      aria-atomic={false}
      className="flex min-h-4 items-start justify-between gap-3 text-caption"
    >
      <p
        className={cx(
          "min-w-0",
          note?.tone === "refused" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {note?.message}
      </p>
      <p className="tabular ml-auto flex shrink-0 gap-2 text-muted-foreground">
        <AnimatePresence initial={false}>
          {saved && (
            <motion.span
              key="saved"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: reduce ? 0 : 0.1, ease: "easeOut" } }}
              exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1, ease: "easeIn" } }}
            >
              {m.record_saved()}
            </motion.span>
          )}
        </AnimatePresence>
        {text.length > max * 0.9 && (
          <span>{m.record_count({ count: Math.min(text.length, max), max })}</span>
        )}
      </p>
    </div>
  );
}
