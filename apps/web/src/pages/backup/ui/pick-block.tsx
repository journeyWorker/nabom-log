import { m, type Say } from "~/shared/i18n/index.ts";
import { Button, FilePick } from "~/shared/ui/index.ts";
import type { Notice } from "../model/use-import.ts";
import { OfflineLine } from "./start-button.tsx";

const NOTICES = {
  tooLarge: m.backup_import_too_large,
  format: m.backup_import_format,
  unreadable: m.backup_import_unreadable,
  uploadError: m.backup_import_upload_error,
  gone: m.backup_import_gone,
} as const satisfies Record<Notice, Say>;

/** The files the choice offers: a bundle is JSON. */
export const BUNDLE_TYPES = [".json", "application/json"];

/**
 * The choice of the file. A file that cannot be restored says why above the button and that the records are as they
 * were, and the button is `다른 파일 고르기`; nothing was sent or kept. With no connection it is off and says why.
 */
export function PickBlock({
  notice,
  checking,
  online,
  onPick,
}: {
  readonly notice: Notice | undefined;
  readonly checking: boolean;
  readonly online: boolean;
  readonly onPick: (file: File) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {notice === undefined && (
        <p className="text-body text-muted-foreground">{m.backup_import_pick_help()}</p>
      )}
      {notice !== undefined && (
        <div role="alert" className="flex flex-col gap-1 text-body">
          <p>{NOTICES[notice]()}</p>
          {notice !== "uploadError" && notice !== "gone" && (
            <p className="text-label text-muted-foreground">{m.backup_import_unchanged()}</p>
          )}
        </div>
      )}
      <FilePick
        accept={BUNDLE_TYPES}
        onFilesChange={([file]) => {
          if (file !== undefined) onPick(file);
        }}
        render={
          <Button
            size={notice === undefined ? "primary" : "touch"}
            className="w-full"
            disabled={!online}
            pending={checking}
            variant={notice === undefined ? "default" : "secondary"}
          />
        }
      >
        {(notice === undefined ? m.backup_import_pick : m.backup_import_pick_another)()}
      </FilePick>
      {!online && <OfflineLine />}
    </div>
  );
}
