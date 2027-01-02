import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { useAddPhotos, type AddPhotos } from "../../model/use-add-photos.ts";
import { PhotoAddTile } from "./photo-add-tile.tsx";

/** The same photo chooser as the diary's grid, for surfaces that already show the day or its photos. */
export function DayPhotoAdd({
  date,
  onPicked,
  className,
}: {
  readonly date: LocalDate;
  /** Told the ids of the photos in the event they are picked in. */
  readonly onPicked?: (ids: ReadonlyArray<string>) => void;
  readonly className?: string | undefined;
}) {
  const add = useAddPhotos(date);
  const pick: AddPhotos["pick"] = (files, replace) => {
    const ids = add.pick(files, replace);
    onPicked?.(ids);
    return ids;
  };
  return <PhotoAddControl date={date} add={{ ...add, pick }} className={className} />;
}

/** A surface that outlives its overlay holds the intake while the overlay closes. */
export function PhotoAddControl({
  date,
  add,
  className,
}: {
  readonly date: LocalDate;
  readonly add: AddPhotos;
  readonly className?: string | undefined;
}) {
  return (
    <div className={className}>
      <PhotoAddTile
        compact
        onPick={add.pick}
        pickerRef={add.pickerRef}
        pending={add.reducing > 0}
        dateLabel={formatFullDate(date)}
      />
    </div>
  );
}
