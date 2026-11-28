import { m } from "~/shared/i18n/index.ts";
import { ProgressLine } from "./progress-line.tsx";

/** The restore under way: its words and its count, `3/8`. The server does the work and goes on with the app closed. */
export function ApplyingView({
  done,
  total,
  lost,
}: {
  readonly done: number;
  readonly total: number;
  /** The progress could not be read just now (no connection). */
  readonly lost: boolean;
}) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <ProgressLine
        label={m.backup_import_applying()}
        detail={m.backup_import_progress({ done, total })}
        done={done}
        total={total}
      />
      {lost && (
        <p className="text-label text-muted-foreground">{m.backup_import_progress_lost()}</p>
      )}
    </div>
  );
}
