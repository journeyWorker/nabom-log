import type { DayPhoto } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { FilePick, Pressable, Spinner } from "~/shared/ui/index.ts";

const TILE = "relative aspect-square w-full overflow-hidden rounded-chip";

/**
 * The photos of the day, three to a row, in the order they were put there, then the places of the photos being made
 * smaller, then `사진 추가`. A photo that has not gone up yet shows a small ring on it.
 */
export function PhotoGrid({
  photos,
  reducing,
  onOpen,
  onPick,
}: {
  readonly photos: ReadonlyArray<DayPhoto>;
  readonly reducing: number;
  readonly onOpen: (photo: DayPhoto) => void;
  readonly onPick: (files: ReadonlyArray<File>) => void;
}) {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map((photo, index) => (
        <li key={photo.id}>
          <Pressable
            aria-label={m.record_photo_open({ n: index + 1 })}
            onClick={() => onOpen(photo)}
            className={`${TILE} block`}
          >
            <PhotoThumb
              photoId={photo.id}
              size="fill"
              {...(photo.local === undefined ? {} : { file: photo.local.thumbnail })}
            />
            {photo.local !== undefined && (
              <span className="absolute inset-0 flex items-center justify-center bg-background/40">
                <Spinner
                  aria-label={m.record_photo_uploading()}
                  className="size-6 text-foreground"
                />
              </span>
            )}
          </Pressable>
        </li>
      ))}
      {Array.from({ length: reducing }, (_, index) => (
        <li key={`reducing-${index}`}>
          <span className={`${TILE} flex items-center justify-center bg-muted`}>
            <Spinner aria-label={m.record_photo_reducing()} className="size-6" />
          </span>
        </li>
      ))}
      <li>
        <FilePick
          accept={["image/jpeg", "image/png"]}
          multiple
          onFilesChange={onPick}
          render={
            <Pressable
              className={`${TILE} flex flex-col items-center justify-center gap-1 border-2 border-dashed border-input text-primary-text active:bg-accent`}
            />
          }
        >
          <IconPlus size={24} />
          <span className="text-caption text-foreground">{m.record_photo_add()}</span>
        </FilePick>
      </li>
    </ul>
  );
}
