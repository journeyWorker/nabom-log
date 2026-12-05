import { Fade } from "~/shared/ui/motion/index.ts";
import { m, type Say } from "~/shared/i18n/index.ts";
import { Card, Item } from "~/shared/ui/index.ts";

const REASONS = {
  "plugin-off": m.backup_import_reason_plugin_off,
  "newer-version": m.backup_import_reason_newer_version,
  "subject-exists": m.backup_import_reason_subject_exists,
  "subject-missing": m.backup_import_reason_subject_missing,
  "sticker-taken": m.backup_import_reason_sticker_taken,
} as const satisfies Record<string, Say>;

/** The words for a reason a record is not entered; a reason this app has no words for is `그 밖의 기록`. */
const reasonLabel = (reason: string): string =>
  (Object.hasOwn(REASONS, reason)
    ? REASONS[reason as keyof typeof REASONS]
    : m.backup_import_reason_other)();

/**
 * `들어오지 않는 기록`: the records the account's own records do not let in (decisions D21: nothing is merged or
 * written over), counted by reason. Counts only: what the records said is not on the screen.
 */
export function NotEntered({
  counts,
}: {
  readonly counts: ReadonlyArray<{ readonly reason: string; readonly count: number }>;
}) {
  const total = counts.reduce((sum, each) => sum + each.count, 0);
  return (
    <Fade fit face={total > 0 && "missing"}>
      <section className="flex flex-col gap-2">
        <h2 className="text-label font-medium text-muted-foreground">
          {m.backup_import_not_entered({ count: total })}
        </h2>
        <Card className="p-1.5">
          <ul className="flex flex-col gap-0.5">
            {counts.map((each) => (
              <li key={each.reason}>
                <Item
                  title={m.backup_import_reason_line({
                    reason: reasonLabel(each.reason),
                    count: each.count,
                  })}
                />
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </Fade>
  );
}
