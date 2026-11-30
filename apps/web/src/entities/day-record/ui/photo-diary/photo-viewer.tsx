import { useState } from "react";
import type { DayPhoto } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import { Button, ImageViewer, type ImageViewerLabels } from "~/shared/ui/index.ts";

/** The viewer's words, for a day's photos. */
export const photoViewerLabels = (): ImageViewerLabels => ({
  viewer: m.record_photo_viewer(),
  close: m.common_close(),
  prev: m.record_photo_prev(),
  next: m.record_photo_next(),
  position: (n, total) => m.record_photo_position({ n, total }),
  thumb: (n) => m.record_photo_open({ n }),
});

/**
 * The photos of a day large, over the day (the shared `ImageViewer`): the one pressed first, and the others of the day
 * one slide away (the one on the device while it has not gone up), `닫기` and `떼기`. It comes in from the right in 200ms
 * and goes in 150ms, as the day does over the calendar; the photo stays drawn while the layer leaves. `떼기` takes the
 * photo shown off the day with no question; the screen offers 되돌리기.
 */
export function PhotoViewer({
  photos,
  openId,
  onOpenId,
  onDetach,
  above = true,
}: {
  readonly photos: ReadonlyArray<DayPhoto>;
  /** The layer is open while it names a photo of the day: the one shown. */
  readonly openId: string | undefined;
  readonly onOpenId: (id: string | undefined) => void;
  /** `떼기`; none when the photos are only looked at (the album). */
  readonly onDetach?: ((photo: DayPhoto) => void) | undefined;
  /** Over a page (`FullLayer` `above`): the look back and the day are pages. */
  readonly above?: boolean;
}) {
  const at = photos.findIndex((photo) => photo.id === openId);
  /* the photo stays drawn while the layer leaves */
  const [last, setLast] = useState(0);
  if (at >= 0 && at !== last) setLast(at);
  const index = at >= 0 ? at : Math.min(last, Math.max(0, photos.length - 1));
  const shown = photos[index];
  const picture = (photo: DayPhoto | undefined, variant: "image" | "thumbnail") =>
    photo === undefined ? null : (
      <PhotoThumb
        key={photo.id}
        photoId={photo.id}
        size={variant === "image" ? "natural" : "fill"}
        variant={variant}
        waiting={photo.waiting === true}
        className={variant === "image" ? undefined : "h-full"}
      />
    );
  return (
    <ImageViewer
      open={at >= 0}
      count={photos.length}
      index={index}
      onIndexChange={(next) => onOpenId(photos[next]?.id)}
      onClose={() => onOpenId(undefined)}
      above={above}
      labels={photoViewerLabels()}
      actions={
        onDetach !== undefined && (
          <Button
            variant="ghost"
            size="touch"
            className="text-label"
            onClick={() => shown !== undefined && onDetach(shown)}
          >
            {m.record_photo_detach()}
          </Button>
        )
      }
      renderImage={(each) => picture(photos[each], "image")}
      renderThumb={(each) => picture(photos[each], "thumbnail")}
    />
  );
}
