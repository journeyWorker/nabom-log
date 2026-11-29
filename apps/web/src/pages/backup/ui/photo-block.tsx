import { m } from "~/shared/i18n/index.ts";
import { Button } from "~/shared/ui/index.ts";
import type { PackStatus } from "../model/use-photo-pack.ts";
import { ProgressLine } from "./progress-line.tsx";
import { StartButton } from "./start-button.tsx";

/**
 * `사진 받기`: the photos of the export as zips made on this device. While one is made the bar says how many of the
 * photos are done; when a zip reaches what a phone can hold it is saved and the next press makes the next file; the
 * photos that are not on the server yet are not in them, and the count says so.
 */
export function PhotoBlock({
  status,
  waiting,
  online,
  onClick,
  onCancel,
}: {
  readonly status: PackStatus;
  /** Photos picked on this device that have not gone up. */
  readonly waiting: number;
  readonly online: boolean;
  readonly onClick: () => void;
  /** Stops the zip that is being made: the photos fetched so far are kept for the next press. */
  readonly onCancel: () => void;
}) {
  const making = status.kind === "making";
  return (
    <div className="flex flex-col gap-2">
      <StartButton
        variant="outline"
        label={(status.kind === "partial" ? m.backup_export_photos_next : m.backup_export_photos)()}
        onClick={onClick}
        pending={making}
        online={online}
        explain={false}
        help={m.backup_export_help_photos()}
        error={status.kind === "error" ? m.backup_export_receive_error() : undefined}
      />
      {status.kind === "making" && status.total > 0 && (
        <ProgressLine
          label={m.backup_export_photo_progress({ done: status.done, total: status.total })}
          done={status.done}
          total={status.total}
        />
      )}
      {making && (
        <Button
          variant="ghost"
          size="touch"
          data-stops-wait=""
          className="self-start px-3 text-label"
          onClick={onCancel}
        >
          {m.backup_export_photos_cancel()}
        </Button>
      )}
      {status.kind === "partial" && (
        <p role="status" className="text-label text-muted-foreground">
          {m.backup_export_photo_part_saved({ done: status.done, total: status.total })}
        </p>
      )}
      {status.kind === "done" && (
        <p role="status" className="text-label text-muted-foreground">
          {m.backup_export_photos_saved({ count: status.count })}
        </p>
      )}
      {status.kind === "none" && (
        <p role="status" className="text-label text-muted-foreground">
          {m.backup_export_photos_none()}
        </p>
      )}
      {(status.kind === "partial" || status.kind === "done") && status.missing > 0 && (
        <p className="text-label text-muted-foreground">
          {m.backup_export_photos_missing({ count: status.missing })}
        </p>
      )}
      {waiting > 0 && (
        <p className="text-label text-muted-foreground">
          {m.backup_export_photos_waiting({ count: waiting })}
        </p>
      )}
    </div>
  );
}
