import { m } from "~/shared/i18n/index.ts";
import { Banner, Button } from "~/shared/ui/index.ts";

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
}: {
  readonly message: string;
  readonly why: string;
  readonly onRetry?: (() => void) | undefined;
  readonly onClose: () => void;
}) {
  return (
    <Banner
      role="alert"
      tone="error"
      action={
        <div className="flex shrink-0 gap-1">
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
      <span className="block">{message}</span>
      <span className="block text-caption">{why}</span>
    </Banner>
  );
}
