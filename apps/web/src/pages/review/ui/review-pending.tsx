import { m } from "~/shared/i18n/index.ts";
import { Skeleton } from "~/shared/ui/index.ts";

/**
 * The place of the look back's body while the day, its stickers and its emotions are read from the server (a screen opened
 * by its address has nothing kept yet): the tile of the big face and the lines under it, drawn from the first frame (these
 * are reads that take as long as a request, not a moment on the device, so there is no delay before it is seen). The
 * foot button is not drawn: there is nothing to go on to yet.
 */
export function ReviewPending() {
  return (
    <div
      role="status"
      aria-label={m.common_loading()}
      className="flex flex-1 flex-col items-center gap-5 py-2"
    >
      <Skeleton aria-hidden className="size-60 rounded-group" />
      <Skeleton aria-hidden className="h-7 w-28" />
      <div aria-hidden className="flex gap-2">
        {[0, 1, 2, 3, 4].map((place) => (
          <Skeleton key={place} className="size-13 rounded-full" />
        ))}
      </div>
    </div>
  );
}
