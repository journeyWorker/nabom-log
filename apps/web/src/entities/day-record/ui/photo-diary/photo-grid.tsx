import type { Ref } from "react";
import type { DayPhoto } from "../../model/use-reads.ts";
import type { AddPhotos } from "../../model/use-add-photos.ts";
import { PhotoThumb } from "../photo-thumb.tsx";
import { photoName, type DayTile } from "../photo-status/day-tiles.ts";
import { PhotoStatusMark } from "../photo-status/photo-status-mark.tsx";
import { m } from "~/shared/i18n/index.ts";
import { Pressable, Spinner } from "~/shared/ui/index.ts";
import { DURATIONS, MotionRow, MotionRows } from "~/shared/ui/motion/index.ts";
import { PhotoAddTile } from "./photo-add-tile.tsx";

const TILE = "relative aspect-square w-full overflow-hidden rounded-chip";
/* a tile's list item takes the focus only when its button cannot: it shows the one focus ring then */
const ITEM = "rounded-chip outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** A picked photo's place while its photo is read and made small: there is no picture yet, so nothing to press. */
function Making({ progress }: { readonly progress: string | undefined }) {
  return (
    <span
      data-slot="photo-place"
      className={`${TILE} flex flex-col items-center justify-center gap-1 bg-muted`}
    >
      <Spinner aria-label={m.record_photo_reducing()} className="size-6" />
      <span aria-hidden className="text-caption text-muted-foreground">
        {m.record_photo_reducing()}
      </span>
      {progress !== undefined && (
        <span aria-hidden className="tabular-nums text-caption text-muted-foreground">
          {progress}
        </span>
      )}
    </span>
  );
}

/** One picture of the grid with its mark: a press opens it large, or the sheet of one that did not get on. */
function Picture({
  tile,
  n,
  onOpen,
  onSheet,
}: {
  readonly tile: DayTile;
  readonly n: number;
  readonly onOpen: () => void;
  readonly onSheet: () => void;
}) {
  const failed = tile.status?.kind === "failed";
  const drawn = (
    <>
      {/* a refused photo is drawn from the device's file; one never made small has none, and the box is left grey */}
      <PhotoThumb
        photoId={tile.id}
        size="fill"
        waiting={tile.photo === undefined || tile.photo.waiting === true}
      />
      <PhotoStatusMark status={tile.status} size="tile" />
    </>
  );
  if (tile.photo === undefined && !failed)
    return (
      <span data-slot="photo-place" className={`${TILE} block`}>
        {drawn}
      </span>
    );
  return (
    <Pressable
      aria-label={photoName(tile, n)}
      aria-haspopup={failed ? "dialog" : undefined}
      onClick={failed ? onSheet : onOpen}
      className={`${TILE} block`}
    >
      {drawn}
    </Pressable>
  );
}

/**
 * The photos of the day and the places of the picked photos that are not on it yet, three to a row, in the order they
 * were picked, then `사진 추가`. A photo that has something to say has its mark and its words on it. When the person adds
 * or takes away a tile (`turn` goes up), the others slide to their new places (D40).
 */
export function PhotoGrid({
  listRef,
  tiles,
  pending,
  done,
  total,
  earlier,
  turn,
  onOpen,
  onOpenSheet,
  onPick,
  pickerRef,
}: {
  /** The grid's list, for the focus of its tiles (`useTileFocus`). */
  readonly listRef: Ref<HTMLUListElement>;
  readonly tiles: ReadonlyArray<DayTile>;
  readonly pending: boolean;
  /** Of the photos of the last pick: how many are done, and how many were picked. */
  readonly done: number;
  readonly total: number;
  /** Places that are not of the last pick: its `n/m` is not put on them. */
  readonly earlier: ReadonlySet<string>;
  /** Goes up when the person changed which tiles there are (`useTileTurn`). */
  readonly turn: number;
  readonly onOpen: (photo: DayPhoto) => void;
  readonly onOpenSheet: (id: string) => void;
  readonly onPick: (files: ReadonlyArray<File>) => void;
  readonly pickerRef: AddPhotos["pickerRef"];
}) {
  const first = tiles.find((tile) => tile.status?.kind === "reducing" && !earlier.has(tile.id))?.id;
  return (
    <ul ref={listRef} className="grid grid-cols-3 gap-2">
      <MotionRows>
        {/* a photo and a place are named by where they stand among the tiles, so no two have one number */}
        {tiles.map((tile, index) => (
          // the item stays while its place turns and becomes the photo, so it can hold the focus its button had
          <MotionRow
            key={tile.id}
            moves={turn}
            slides={DURATIONS.base}
            tabIndex={-1}
            className={ITEM}
            data={{ "data-tile": tile.id, "data-order": tile.order }}
          >
            {tile.photo === undefined && tile.status?.kind === "reducing" ? (
              <Making
                progress={
                  tile.id === first && total > 1 && done < total
                    ? m.record_photo_progress({ done: Math.min(done + 1, total), total })
                    : undefined
                }
              />
            ) : (
              <Picture
                tile={tile}
                n={index + 1}
                onOpen={() => tile.photo !== undefined && onOpen(tile.photo)}
                onSheet={() => onOpenSheet(tile.id)}
              />
            )}
          </MotionRow>
        ))}
        <MotionRow key="add" moves={turn} slides={DURATIONS.base} tabIndex={-1} className={ITEM}>
          <PhotoAddTile onPick={onPick} pickerRef={pickerRef} pending={pending} />
        </MotionRow>
      </MotionRows>
    </ul>
  );
}
