import { createPortal } from "react-dom";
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
  noticeHost,
}: {
  readonly date: LocalDate;
  readonly className?: string | undefined;
  readonly alertAlign?: "start" | "end" | "stretch" | undefined;
  readonly noticeHost?: HTMLElement | null | undefined;
}) {
  const add = useAddPhotos(date);
  return (
    <PhotoAddControl
      date={date}
      add={add}
      className={className}
      alertAlign={alertAlign}
      noticeHost={noticeHost}
    />
  );
}

/** A surface that outlives its overlay holds the intake while the overlay closes. */
export function PhotoAddControl({
  date,
  add,
  className,
  alertAlign = "start",
  noticeHost,
}: {
  readonly date: LocalDate;
  readonly add: AddPhotos;
  readonly className?: string | undefined;
  readonly alertAlign?: "start" | "end" | "stretch" | undefined;
  readonly noticeHost?: HTMLElement | null | undefined;
}) {
  const upload = usePhotoUploadFailure(add.ids);
  const reducing = add.reducing > 0 ? m.record_photo_reducing() : undefined;
  const intakeFailed = reducing === undefined && add.failed > 0;
  const docked = noticeHost !== undefined;
  const notice = (
    <Fade
      fit
      face={intakeFailed ? "intake" : upload.count > 0 && "upload"}
      className={docked ? "[&>div]:px-margin [&>div]:pt-1 [&>div]:pb-2" : undefined}
    >
      {intakeFailed ? (
        <PhotoIntakeFailure add={add} compact={docked} />
      ) : (
        <PhotoFailure
          message={m.record_photo_upload_failed({ count: upload.count })}
          why={m.record_photo_why_upload()}
          onRetry={upload.retry}
          onClose={upload.dismiss}
          compact={docked}
        />
      )}
    </Fade>
  );
  return (
    <div className={cx("relative", className)}>
      <PhotoAddTile
        compact
        onPick={add.pick}
        onPress={add.choose}
        pickerRef={add.pickerRef}
        pending={reducing !== undefined}
        dateLabel={formatFullDate(date)}
      />
      <span role="status" aria-label={reducing} className="sr-only">
        {reducing}
      </span>
      {noticeHost !== undefined ? (
        noticeHost !== null && createPortal(notice, noticeHost)
      ) : (
        <div
          className={cx(
            "absolute top-full z-20 mt-1",
            alertAlign === "stretch" && "inset-x-0",
            alertAlign === "start" && "start-0 w-52",
            alertAlign === "end" && "end-0 w-52",
          )}
        >
          {notice}
        </div>
      )}
    </div>
  );
}
