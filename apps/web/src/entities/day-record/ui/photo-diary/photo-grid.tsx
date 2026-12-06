import type { DayPhoto } from "../../model/use-reads.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { m } from "~/shared/i18n/index.ts";
import { IconPlus } from "~/shared/ui/art/index.ts";
import { usePhotoProgress } from "~/shared/outbox/index.ts";
import { FilePick, Pressable, ProgressRing, Spinner } from "~/shared/ui/index.ts";

const TILE = "relative aspect-square w-full overflow-hidden rounded-chip";

/**
 * The mark over a photo that has not gone up, Avara's `upload` item on the photo's own tile: it waits its turn (a turning
 * mark), then a ring of Avara's `progress` (circular) fills as its files go, with the percent under it; the value is the
 * one the sending has (D83), not one made up to look busy. The bytes take it to 95% and the ring stands there while the
 * server keeps the photo; the mark is gone at once when it has.
 */
function Sending({ id }: { readonly id: string }) {
  const progress = usePhotoProgress(id);
  const percent = progress === undefined ? undefined : Math.round(progress * 100);
  return (
    <span
      data-slot="photo-sending"
      className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/40"
    >
      {percent === undefined ? (
        <Spinner aria-label={m.record_photo_uploading()} className="size-6 text-foreground" />
      ) : (
        <ProgressRing
          value={percent}
          aria-label={m.record_photo_percent({ percent })}
          className="rounded-full bg-background/85 p-0.5"
        />
      )}
      {/* the words of the ring, on a plate of their own so any photo under them can be read past; the ring tells a reader the same */}
      <span
        aria-hidden
        className="tabular rounded-full bg-background/85 px-2 py-0.5 text-caption text-foreground"
      >
        {percent === undefined ? m.record_photo_uploading() : m.record_photo_percent({ percent })}
      </span>
    </span>
  );
}

/**
 * The photos of the day, three to a row, in the order they were put there, then the places of the photos being made
 * smaller, then `사진 추가`. A photo that has not gone up yet shows a small ring on it.
 */
export function PhotoGrid({
  photos,
  reducing,
  done,
  total,
  onOpen,
  onPick,
}: {
  readonly photos: ReadonlyArray<DayPhoto>;
  readonly reducing: number;
  /** Of the photos of the last pick: how many are done, and how many were picked. */
  readonly done: number;
  readonly total: number;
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
            <PhotoThumb photoId={photo.id} size="fill" waiting={photo.waiting === true} />
            {photo.waiting === true && <Sending id={photo.id} />}
          </Pressable>
        </li>
      ))}
      {Array.from({ length: reducing }, (_, index) => (
        <li key={`reducing-${index}`}>
          <span className={`${TILE} flex flex-col items-center justify-center gap-1 bg-muted`}>
            <Spinner aria-label={m.record_photo_reducing()} className="size-6" />
            <span aria-hidden className="text-caption text-muted-foreground">
              {m.record_photo_reducing()}
            </span>
            {index === 0 && total > 1 && (
              <span aria-hidden className="tabular-nums text-caption text-muted-foreground">
                {m.record_photo_progress({ done: Math.min(done + 1, total), total })}
              </span>
            )}
          </span>
        </li>
      ))}
      <li>
        <FilePick
          accept={["image/*"]}
          multiple
          onFilesChange={onPick}
          render={
            <Pressable
              disabled={reducing > 0}
              className={`${TILE} flex flex-col items-center justify-center gap-1 border-2 border-dashed border-input text-primary-text enabled:active:bg-accent disabled:opacity-50`}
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
