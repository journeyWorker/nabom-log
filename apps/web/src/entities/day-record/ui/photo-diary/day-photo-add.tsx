import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { useAddPhotos, type AddPhotos } from "../../model/use-add-photos.ts";
import { PhotoAddTile } from "./photo-add-tile.tsx";

/** The same photo chooser as the diary's grid, for surfaces that already show the day or its photos. */
export function DayPhotoAdd({
  date,
  className,
}: {
  readonly date: LocalDate;
  readonly className?: string | undefined;
}) {
  const add = useAddPhotos(date);
  return <PhotoAddControl date={date} add={add} className={className} />;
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
