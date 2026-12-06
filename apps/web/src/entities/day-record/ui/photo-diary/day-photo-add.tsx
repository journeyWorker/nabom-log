import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatFullDate, type LocalDate } from "~/shared/lib/dates.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { useAddPhotos, type AddPhotos } from "../../model/use-add-photos.ts";
import { PhotoAddTile } from "./photo-add-tile.tsx";
import { PhotoFailure, PhotoIntakeFailure, usePhotoUploadFailure } from "./photo-failure.tsx";

/** The same photo chooser as the diary's grid, for surfaces that already show the day or its photos. */
export function DayPhotoAdd({
  date,
  className,
  alertAlign,
}: {
  readonly date: LocalDate;
  readonly className?: string | undefined;
  readonly alertAlign?: "start" | "end" | "stretch" | undefined;
}) {
  const add = useAddPhotos(date);
  return <PhotoAddControl date={date} add={add} className={className} alertAlign={alertAlign} />;
}

/** A surface that outlives its overlay holds the intake while the overlay closes. */
export function PhotoAddControl({
  date,
  add,
  className,
  alertAlign = "start",
}: {
  readonly date: LocalDate;
  readonly add: AddPhotos;
  readonly className?: string | undefined;
  readonly alertAlign?: "start" | "end" | "stretch" | undefined;
}) {
  const upload = usePhotoUploadFailure(add.ids);
  const reducing = add.reducing > 0 ? m.record_photo_reducing() : undefined;
  const intakeFailed = reducing === undefined && add.failed > 0;
  return (
    <div className={cx("relative", className)}>
      <PhotoAddTile
        compact
        onPick={add.pick}
        pending={reducing !== undefined}
        dateLabel={formatFullDate(date)}
      />
      <span role="status" aria-label={reducing} className="sr-only">
        {reducing}
      </span>
      <div
        className={cx(
          "absolute top-full z-20 mt-1",
          alertAlign === "stretch" && "inset-x-0",
          alertAlign === "start" && "start-0 w-52",
          alertAlign === "end" && "end-0 w-52",
        )}
      >
        <Fade fit face={intakeFailed ? "intake" : upload.count > 0 && "upload"}>
          {intakeFailed ? (
            <PhotoIntakeFailure add={add} />
          ) : (
            <PhotoFailure
              message={m.record_photo_upload_failed({ count: upload.count })}
              why={m.record_photo_why_upload()}
              onRetry={upload.retry}
              onClose={upload.dismiss}
            />
          )}
        </Fade>
      </div>
    </div>
  );
}
