import { ImageFade } from "~/shared/ui/motion/index.ts";
import type { Ref } from "react";
import { useEffect, useState } from "react";
import { m } from "~/shared/i18n/index.ts";
import { formatShort } from "~/shared/lib/dates.ts";
import { Button } from "~/shared/ui/index.ts";
import { MotionRow } from "~/shared/ui/motion/index.ts";
import type { RecordView } from "../model/use-records.ts";

/** A quiet button that comes first in the line stands on the text's own line: its 16px of padding is the card's. */
const QUIET = "-ml-4 px-4";

/** The small picture of a photo waiting to go: its file is on the device, so it is shown from there. */
function Thumbnail({ blob }: { readonly blob: Blob }) {
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url === undefined ? (
    <span aria-hidden className="size-14 shrink-0 rounded-chip bg-muted" />
  ) : (
    <ImageFade src={url} alt="" className="size-14 shrink-0 rounded-chip object-cover" />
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
        <div className="flex flex-col gap-3 rounded-surface border border-border bg-card p-4">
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
