import { m } from "~/shared/i18n/index.ts";
import { clearUploadFailed, dismissUploadFailed, useUploadFailed } from "~/shared/outbox/index.ts";
import { useSync } from "~/shared/sync/index.ts";
import { Alert, Button } from "~/shared/ui/index.ts";
import type { AddPhotos } from "../../model/use-add-photos.ts";

/**
 * What a photo that did not get on the day says, whether it could not be made smaller or could not go up: the words and
 * why, `다시 해보기` and `닫기`, until the person answers. One strip for both, so the same thing is said the same way.
 * `다시 해보기` is only for what a second try may change (the server was busy, the connection broke): a photo this
 * device cannot open comes out the same again, and its strip has `닫기` alone (no `onRetry`).
 */
export function PhotoFailure({
  message,
  why,
  onRetry,
  onClose,
  compact,
}: {
  readonly message: string;
  readonly why: string;
  readonly onRetry?: (() => void) | undefined;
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
            <Button variant="outline" size="touch" onClick={onRetry}>
              {m.record_photo_retry()}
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
  const why =
    add.why === "format"
      ? m.record_photo_why_format()
      : add.why === "size"
        ? m.record_photo_why_size()
        : add.why === "storage"
          ? m.record_photo_why_storage()
          : m.record_photo_why_other();
  return (
    <PhotoFailure
      message={m.record_photo_reduce_failed({ count: add.failed })}
      why={why}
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
