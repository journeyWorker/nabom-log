import { m } from "~/shared/i18n/index.ts";
import {
  clearUploadFailed,
  dismissUploadFailed,
  useUploadFailed,
  type PhotoSlotFailure,
} from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { Alert, Button } from "~/shared/ui/index.ts";
import type { AddPhotos } from "../../model/use-add-photos.ts";

/** Why a photo did not get on, in words. */
export const WHY_NOT_ON: Readonly<Record<PhotoSlotFailure, () => string>> = {
  read: m.record_photo_why_read,
  format: m.record_photo_why_format,
  size: m.record_photo_why_size,
  storage: m.record_photo_why_storage,
  other: m.record_photo_why_other,
};

/**
 * What a photo that did not get on the day says, whether it could not be made smaller or could not go up: the words and
 * why, `다시 해보기` and `닫기`, until the person answers. One strip for both, so the same thing is said the same way.
 * `다시 해보기` is for a second try that can help, including selecting a fresh copy of a photo that could not be read.
 * The strip of one place has `지우기` too.
 */
export function PhotoFailure({
  message,
  why,
  onRetry,
  retryWaits,
  onErase,
  onClose,
  compact,
}: {
  readonly message: string;
  readonly why: string;
  readonly onRetry?: (() => void) | undefined;
  /** A second try cannot be asked for yet: its button is there and takes no press. */
  readonly retryWaits?: boolean | undefined;
  readonly onErase?: (() => void) | undefined;
  readonly onClose: () => void;
  readonly compact?: boolean | undefined;
}) {
  return (
    <Alert
      role="alert"
      tone="error"
      title={message}
      compact={compact ?? false}
      className="[background-image:none]"
      action={
        <div className="flex flex-wrap justify-end gap-1">
          {onRetry !== undefined && (
            <Button variant="outline" size="touch" disabled={retryWaits} onClick={onRetry}>
              {m.record_photo_retry()}
            </Button>
          )}
          {onErase !== undefined && (
            <Button variant="ghost" size="touch" onClick={onErase}>
              {m.routine_offplan_erase()}
            </Button>
          )}
          <Button variant="ghost" size="touch" onClick={onClose}>
            {m.common_close()}
          </Button>
        </div>
      }
    >
      {why}
    </Alert>
  );
}

export function PhotoIntakeFailure({
  add,
  compact,
}: {
  readonly add: AddPhotos;
  readonly compact?: boolean | undefined;
}) {
  return (
    <PhotoFailure
      message={m.record_photo_reduce_failed({ count: add.failed })}
      why={WHY_NOT_ON[add.why ?? "other"]()}
      onRetry={add.retry}
      onClose={add.dismissFailed}
      compact={compact}
    />
  );
}

export function usePhotoUploadFailure(ids: ReadonlyArray<string>) {
  const failed = useUploadFailed(ids);
  const sync = useSync();
  return {
    count: failed.length,
    retry: () => {
      for (const id of failed) clearUploadFailed(id);
      sync.sendNow();
    },
    dismiss: () => dismissUploadFailed(failed),
  };
}
