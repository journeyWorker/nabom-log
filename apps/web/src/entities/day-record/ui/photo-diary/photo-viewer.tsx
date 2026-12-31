import { Fade } from "~/shared/ui/motion/index.ts";
import { useEffect, useState } from "react";
import type { DayPhoto } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import type { LocalDate } from "~/shared/lib/dates.ts";
import { photoViewerOpened } from "~/shared/outbox/index.ts";
import { Button, ImageViewer, Skeleton, type ImageViewerLabels } from "~/shared/ui/index.ts";
import { useAddPhotos } from "../../model/use-add-photos.ts";
import { PhotoAddControl } from "./day-photo-add.tsx";

/** The viewer's words, for a day's photos. */
export const photoViewerLabels = (): ImageViewerLabels => ({
  viewer: m.record_photo_viewer(),
  close: m.common_close(),
  prev: m.record_photo_prev(),
  next: m.record_photo_next(),
  position: (n, total) => m.record_photo_position({ n, total }),
  thumb: (n) => m.record_photo_open({ n }),
});

/** What names a place of the day's photos whose photo has not been read yet: `slot:3`. */
const SLOT = "slot:";

/**
 * The photos of a day large, over the day (the shared `ImageViewer`): the one pressed first, and the others of the day
 * one slide away (the one on the device while it has not gone up), `닫기` and `떼기`. It comes in from the right in 200ms
 * and goes in 150ms, as the day does over the calendar; the photo stays drawn while the layer leaves. `떼기` takes the
 * photo shown off the day with no question; the screen offers 되돌리기.
 *
 * `total` is how many photos the day has when that is known before they are all read (the album's card says `+2장`): the
 * viewer counts them all from the first frame (`1 / 5`, five dots, five thumbnails), and a place whose photo has not come
 * yet is a frame of the same size that waits, so nothing changes its number when the read answers (D40).
 */
export function PhotoViewer({
  date,
  photos,
  total = photos.length,
  openId,
  onOpenId,
  onDetach,
  above = true,
  appear,
}: {
  readonly date: LocalDate;
  readonly photos: ReadonlyArray<DayPhoto>;
  readonly total?: number;
  /** The layer is open while it names a photo of the day (or a place of one still read, `slot:<n>`): the one shown. */
  readonly openId: string | undefined;
  readonly onOpenId: (id: string | undefined) => void;
  /** `떼기`; the album does not detach from its viewer. */
  readonly onDetach?: ((photo: DayPhoto) => void) | undefined;
  /** Over a page (`FullLayer` `above`): the look back and the day are pages. */
  readonly above?: boolean;
  /** `FullLayer` `appear`. */
  readonly appear?: boolean;
}) {
  const add = useAddPhotos(date);
  const reducing = add.reducing > 0 ? m.record_photo_reducing() : undefined;
  const count = Math.max(photos.length, total);
  const at =
    openId?.startsWith(SLOT) === true
      ? Number(openId.slice(SLOT.length))
      : photos.findIndex((photo) => photo.id === openId);
  const open = at >= 0 && at < count;
  /* the layer covers the app bar: a photo that does not get on meanwhile is told by a toast */
  useEffect(() => (open ? photoViewerOpened() : undefined), [open]);
  /* the photo stays drawn while the layer leaves */
  const [last, setLast] = useState(0);
  if (open && at !== last) setLast(at);
  const index = open ? at : Math.min(last, Math.max(0, count - 1));
  const shown = photos[index];
  const picture = (each: number, variant: "image" | "thumbnail") => {
    const photo = photos[each];
    return (
      <Fade face={photo?.id ?? "waiting"} className="size-full [&>div]:size-full">
        {photo === undefined ? (
          <Skeleton
            role="img"
            aria-label={m.common_loading()}
            className={
              variant === "image"
                ? "aspect-square max-h-full w-full max-w-md rounded-chip"
                : "size-full rounded-chip"
            }
          />
        ) : (
          <PhotoThumb
            key={photo.id}
            photoId={photo.id}
            size={variant === "image" ? "natural" : "fill"}
            variant={variant}
            waiting={photo.waiting === true}
            className={variant === "image" ? undefined : "h-full"}
          />
        )}
      </Fade>
    );
  };
  return (
    <ImageViewer
      open={open}
      count={count}
      index={index}
      onIndexChange={(next) => onOpenId(photos[next]?.id ?? `${SLOT}${next}`)}
      onClose={() => onOpenId(undefined)}
      above={above}
      appear={appear}
      labels={photoViewerLabels()}
      actions={
        <>
          {onDetach !== undefined && shown !== undefined && (
            <Button
              variant="ghost"
              size="touch"
              className="text-label"
              onClick={() => onDetach(shown)}
            >
              {m.record_photo_detach()}
            </Button>
          )}
          <PhotoAddControl date={date} add={add} className="w-28" />
          {/* this layer has no status cell, so the making small of a pick is read here */}
          <span role="status" aria-label={reducing} className="sr-only">
            {reducing}
          </span>
        </>
      }
      renderImage={(each) => picture(each, "image")}
      renderThumb={(each) => picture(each, "thumbnail")}
    />
  );
}
