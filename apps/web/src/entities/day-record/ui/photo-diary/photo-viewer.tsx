import { useState } from "react";
import type { DayPhoto } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import { IconClose } from "~/shared/ui/art/index.ts";
import { Button, FullLayer, IconButton } from "~/shared/ui/index.ts";

/**
 * A photo large, over the day: the big picture (the one on the device while it has not gone up), `닫기` and `떼기`.
 * It comes in from the right in 200ms and goes in 150ms, as the day does over the calendar. The photo stays drawn
 * while the layer leaves. `떼기` takes the photo off the day with no question; the screen offers 되돌리기.
 */
export function PhotoViewer({
  photo,
  onClose,
  onDetach,
}: {
  /** The layer is open while a photo is given. */
  readonly photo: DayPhoto | undefined;
  readonly onClose: () => void;
  readonly onDetach: (photo: DayPhoto) => void;
}) {
  const [shown, setShown] = useState(photo);
  if (photo !== undefined && photo !== shown) setShown(photo);
  return (
    <FullLayer
      open={photo !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      aria-label={m.record_photo_viewer()}
      className="h-dvh w-full bg-background outline-none"
    >
      <div className="mx-auto flex h-dvh max-w-md flex-col outline-none">
        <div className="flex h-row shrink-0 items-center justify-between px-2">
          <IconButton label={m.common_close()} variant="ghost" onClick={onClose}>
            <IconClose />
          </IconButton>
          <Button
            variant="ghost"
            size="touch"
            className="text-label"
            onClick={() => shown !== undefined && onDetach(shown)}
          >
            {m.record_photo_detach()}
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center px-page pb-8">
          {shown !== undefined && (
            <PhotoThumb
              key={shown.id}
              photoId={shown.id}
              size="natural"
              variant="image"
              {...(shown.local === undefined ? {} : { file: shown.local.image })}
            />
          )}
        </div>
      </div>
    </FullLayer>
  );
}
