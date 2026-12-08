import { useId, useState } from "react";
import { useDayPhotos, useDayRecord } from "../../model/use-reads.ts";
import { useRecordActions } from "../../model/use-record-actions.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { todayOf, type LocalDate } from "~/shared/lib/dates.ts";
import { RefusalLines, UnsentMark, useRefusalsAt, useUnsentAt } from "~/shared/outbox/index.ts";
import { SectionTitle, Skeleton, showToast } from "~/shared/ui/index.ts";
import { Collapse, Fade } from "~/shared/ui/motion/index.ts";
import { useAddPhotos } from "../../model/use-add-photos.ts";
import { DiaryField } from "./diary-field.tsx";
import { PhotoFailure, PhotoIntakeFailure, usePhotoUploadFailure } from "./photo-failure.tsx";
import { PhotoGrid } from "./photo-grid.tsx";
import { PhotoViewer } from "./photo-viewer.tsx";

/** The places of the photos and of the diary while they are read, the height they will have. */
function Skeletons() {
  return (
    <div aria-label={m.common_loading()} className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((tile) => (
          <Skeleton key={tile} className="aspect-square w-full rounded-chip" />
        ))}
      </div>
      <Skeleton className="h-45.5 w-full rounded-chip" />
    </div>
  );
}

/**
 * The 사진 & 일기 section of a day: the photos with `사진 추가`, and under them the diary. A photo is picked, made
 * smaller on the device and put on the day; pressing one shows it large with `떼기`. A day that has not come has
 * neither the photos nor the diary, and says nothing in their place: the date above says why.
 */
export function PhotoDiary({
  date,
  online,
}: {
  readonly date: LocalDate;
  readonly online: boolean;
}) {
  const headingId = useId();
  const photos = useDayPhotos(date);
  const day = useDayRecord(date);
  const actions = useRecordActions();
  const owner = useViewer().data?.id;
  const reasons = useRefusalsAt(owner, "photos", date);
  const unsent = useUnsentAt(owner, "photos", date, online);
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const ahead = date > todayOf();
  const add = useAddPhotos(date);
  const upload = usePhotoUploadFailure(
    photos.photos.filter((photo) => photo.waiting === true).map((photo) => photo.id),
  );
  const reads = [photos.status, day.status];
  const status = reads.every((each) => each === "success")
    ? "success"
    : reads.includes("error")
      ? "error"
      : "pending";
  /* a read that cannot be answered is said once, at the foot of the page: here the place is left empty */
  const unread = status === "error" || (status === "pending" && !online);

  const detach = (id: string): void => {
    setOpenId(undefined);
    void actions.detachPhoto(id).then((kept) => {
      if (kept)
        showToast({
          message: m.record_photo_detached(),
          action: { label: m.common_undo(), onClick: () => void actions.attachPhoto(id, date) },
        });
    });
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 pt-8">
      <div className="flex items-center gap-3">
        <SectionTitle id={headingId}>{m.record_section_diary()}</SectionTitle>
        <UnsentMark show={unsent} />
      </div>
      <Fade
        face={!ahead && !unread && status}
        className="[&>div]:flex [&>div]:flex-col [&>div]:gap-3"
      >
        {!ahead && status === "pending" && !unread && <Skeletons />}
        {!ahead && status === "success" && (
          <>
            <div className="relative">
              <PhotoGrid
                photos={photos.photos}
                reducing={add.reducing}
                done={add.done}
                total={add.total}
                onOpen={(photo) => setOpenId(photo.id)}
                onPick={add.pick}
                pickerRef={add.pickerRef}
              />
              {/* Intake can answer late; show it over the photo area without moving the diary. */}
              <div className="absolute inset-x-0 top-0 z-10">
                <Fade face={add.reducing === 0 && add.failed > 0 && "intake"}>
                  <PhotoIntakeFailure add={add} />
                </Fade>
              </div>
              <Collapse show={upload.count > 0} duration="base">
                <div className="pt-3">
                  <PhotoFailure
                    message={m.record_photo_upload_failed({ count: upload.count })}
                    why={m.record_photo_why_upload()}
                    onRetry={upload.retry}
                    onClose={upload.dismiss}
                  />
                </div>
              </Collapse>
            </div>
            <RefusalLines messages={reasons} />
            <DiaryField key={date} date={date} held={day.record.diary} online={online} />
          </>
        )}
      </Fade>
      <PhotoViewer
        date={date}
        photos={photos.photos}
        openId={openId}
        onOpenId={setOpenId}
        onDetach={(photo) => detach(photo.id)}
      />
    </section>
  );
}
