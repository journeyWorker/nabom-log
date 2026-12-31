import { Fade, ImageFade } from "~/shared/ui/motion/index.ts";
import type { Ref } from "react";
import { useEffect, useState } from "react";
import { PhotoStatusMark, PhotoThumb, useLargeText } from "~/entities/day-record/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { usePhotoStatus, type PhotoStatus } from "~/shared/outbox/index.ts";
import { IconCheck } from "~/shared/ui/art/index.ts";
import { Badge, Button, Pressable } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import type { RecordView } from "../model/use-records.ts";

/** A quiet button that comes first in the line stands on the text's own line: its 16px of padding is the card's. */
const QUIET = "-ml-4 px-4";

/** The small picture of a photo waiting to go: its file is on the device, so it is shown from there. */
function Thumbnail({ blob }: { readonly blob: Blob }) {
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") setUrl(reader.result);
    });
    reader.readAsDataURL(blob);
    return () => reader.abort();
  }, [blob]);
  return url === undefined ? (
    <span aria-hidden className="size-14 shrink-0 rounded-chip bg-muted" />
  ) : (
    <ImageFade src={url} alt="" className="size-14 shrink-0 rounded-chip object-cover" />
  );
}

const wordsOf = (state: PhotoStatus): string => {
  switch (state.kind) {
    case "reducing":
      return m.record_photo_line_reducing();
    case "sending":
      return state.progress === undefined
        ? m.record_photo_uploading()
        : m.record_photo_percent({ percent: Math.round(state.progress * 100) });
    case "waiting":
      return m.record_photo_goes_later();
    case "failed":
      return m.record_photo_line_failed();
    case "sent":
      return m.record_photo_line_sent();
  }
};

/**
 * The line of a photo to add: its small picture with the mark it has on its day, and where it stands in the same words.
 * One that did not get on is one press, the whole card but `{날짜} 보기`, which opens the sheet every other place opens:
 * sending it again and erasing it are done there. The line is as tall in every state. One whose photo another window
 * erased stays where it is, faded and saying nothing, until the list is opened again.
 */
export function PhotoRecordRow({
  view,
  photo,
  onOpen,
  onOpenDay,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly view: RecordView;
  readonly photo: NonNullable<RecordView["photo"]>;
  readonly onOpen: () => void;
  readonly onOpenDay: (day: string) => void;
}) {
  const large = useLargeText();
  const status = usePhotoStatus(photo);
  /* the server's answer is drawn for a while only, and the device has nothing of the photo after: a line that saw it keeps saying so */
  const [sentId, setSentId] = useState<string>();
  if (sentId !== photo.id && status?.kind === "sent") setSentId(photo.id);
  const sent = sentId === photo.id || status?.kind === "sent";
  const gone = !sent && status?.kind === "gone";
  /* nothing is said before the device has answered, nor of a photo that is gone */
  const state: PhotoStatus | undefined = sent
    ? { kind: "sent" }
    : status?.kind === "gone"
      ? undefined
      : status;
  const failed = state?.kind === "failed";
  return (
    <MotionRow ref={ref}>
      <div className="pb-3">
        <div
          data-line={view.key}
          tabIndex={-1}
          className={cx(
            "relative flex rounded-surface border border-border bg-card p-4 transition-colors duration-instant has-[[data-press]:active]:bg-accent motion-reduce:transition-none",
            large ? "flex-col gap-1" : "items-center gap-2",
          )}
        >
          {/* said by the press over it when there is one */}
          <div aria-hidden={failed || undefined} className="flex min-w-0 flex-1 items-center gap-3">
            <span className="relative block size-14 shrink-0 overflow-hidden rounded-chip bg-muted">
              <PhotoThumb
                photoId={photo.id}
                size="fill"
                waiting={!sent}
                className={cx(
                  "transition-opacity duration-fast motion-reduce:transition-none",
                  gone && "opacity-0",
                )}
              />
              <PhotoStatusMark status={state} size="line" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-caption break-keep text-muted-foreground">
                <span className={cx("font-medium", !gone && "text-foreground")}>{view.kind}</span>
                {view.date !== undefined && (
                  <span className="tabular whitespace-nowrap"> · {view.date}</span>
                )}
              </span>
              {/* the line of words is kept when it says nothing, so no line changes its height */}
              <span className="flex min-h-[1lh] text-label">
                <Fade inline face={state?.kind ?? false}>
                  {state === undefined ? null : failed ? (
                    <Badge variant="error-text" className="gap-0.5 py-0 text-label">
                      {wordsOf(state)}
                    </Badge>
                  ) : (
                    <span
                      className={cx(
                        "tabular flex items-center gap-0.5 text-label whitespace-nowrap",
                        state.kind === "sent"
                          ? "font-bold text-success-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {state.kind === "sent" && <IconCheck size={16} className="shrink-0" />}
                      {/* the number changes too often to be read */}
                      {state.kind === "sending" && state.progress !== undefined ? (
                        <>
                          <span aria-hidden>{wordsOf(state)}</span>
                          <span className="sr-only">{m.record_photo_uploading()}</span>
                        </>
                      ) : (
                        wordsOf(state)
                      )}
                    </span>
                  )}
                </Fade>
              </span>
            </span>
          </div>
          {failed && (
            <Pressable
              data-press=""
              aria-haspopup="dialog"
              aria-label={m.record_photo_line_name({ date: view.date ?? "" })}
              onClick={onOpen}
              className="absolute inset-0 rounded-surface"
            />
          )}
          <Button
            variant="ghost"
            size="touch"
            className={cx("relative shrink-0", large ? "-ml-4 self-start px-4" : "-mr-3 px-3")}
            onClick={() => onOpenDay(photo.day)}
          >
            {m.rejected_view_day({ date: formatShort(photo.day) })}
          </Button>
        </div>
      </div>
    </MotionRow>
  );
}

/**
 * One record. What it was (the kind, the day), what the person wrote or named, and for a refused one the reason in
 * words and what can be done: `다시 보내기` only when the server will take it again (`canSendAgain`), `글 복사` when
 * there is a text, `{날짜} 보기` (the day it is about, to see what is there before it is deleted) when it names a day,
 * `지우기` always. A record that waits to go has no reason and nothing to press. It folds shut when it is gone (the
 * same 100ms fold as a routine leaving the list); the space between rows is inside the fold so nothing jumps after it.
 */
export function RecordRow({
  view,
  actions,
  ref,
}: {
  readonly ref?: Ref<HTMLLIElement>;
  readonly view: RecordView;
  /** What can be done with the record; a record waiting to go has none. */
  readonly actions?: {
    readonly onResend: (view: RecordView) => void;
    readonly onCopy: (text: string) => void;
    readonly onDelete: (view: RecordView) => void;
    readonly onOpenDay: (day: string) => void;
  };
}) {
  const viewed = view.day;
  const deleteFirst =
    viewed === undefined && view.sendAgain === undefined && view.text === undefined;
  return (
    <MotionRow ref={ref}>
      <div className="pb-3">
        <div
          data-line={view.key}
          tabIndex={-1}
          className="flex flex-col gap-3 rounded-surface border border-border bg-card p-4"
        >
          <div className="flex items-start gap-3">
            {view.thumbnail !== undefined && <Thumbnail blob={view.thumbnail} />}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-caption text-muted-foreground">
                <span className="font-medium text-foreground">{view.kind}</span>
                {view.date !== undefined && <span className="tabular"> · {view.date}</span>}
              </p>
              {view.name !== undefined && <p className="break-words text-body">{view.name}</p>}
              {view.change !== undefined && (
                <p className="text-label text-muted-foreground">{view.change}</p>
              )}
              {view.preview !== undefined && (
                <p className="line-clamp-3 break-words whitespace-pre-line text-body select-text">
                  {view.preview}
                </p>
              )}
              {view.reason !== undefined && (
                <p role="status" className="text-label text-destructive">
                  {view.reason}
                </p>
              )}
            </div>
          </div>
          {actions !== undefined && (
            <div className="flex flex-wrap gap-2">
              {viewed !== undefined && (
                <Button
                  variant="ghost"
                  size="touch"
                  className={QUIET}
                  onClick={() => actions.onOpenDay(viewed)}
                >
                  {m.rejected_view_day({ date: formatShort(viewed) })}
                </Button>
              )}
              {view.sendAgain !== undefined && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="touch"
                    disabled={view.sendAgain === "tomorrow"}
                    pending={view.resending}
                    onClick={() => actions.onResend(view)}
                  >
                    {m.rejected_resend()}
                  </Button>
                  {view.sendAgain === "tomorrow" && (
                    <p className="text-label text-muted-foreground">
                      {m.rejected_resend_tomorrow()}
                    </p>
                  )}
                </div>
              )}
              {view.text !== undefined && (
                <Button
                  variant="outline"
                  size="touch"
                  onClick={() => view.text !== undefined && actions.onCopy(view.text)}
                >
                  {m.rejected_copy_text()}
                </Button>
              )}
              <Button
                variant="ghost"
                size="touch"
                className={deleteFirst ? QUIET : undefined}
                onClick={() => actions.onDelete(view)}
              >
                {m.rejected_delete()}
              </Button>
            </div>
          )}
        </div>
      </div>
    </MotionRow>
  );
}
