import type { ReactElement } from "react";
import { m } from "~/shared/i18n/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import type { PhotoStatus } from "~/shared/outbox/index.ts";
import { IconAlert, IconCheck, IconWifiOff } from "~/shared/ui/art/index.ts";
import { Badge, ProgressRing, Spinner } from "~/shared/ui/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";

export interface PhotoStatusMarkProps {
  /** None for a photo with nothing to say: the mark that was there fades where it stood. */
  readonly status: PhotoStatus | undefined;
  /** What it stands on: the 44px photo of a day's row, a tile of the grid, the 56px picture of a record line. */
  readonly size: "thumb" | "tile" | "line";
}

/** The round plate of a waiting or working mark, the size of the ring it holds. */
const PLATE =
  "flex size-7 items-center justify-center rounded-full bg-background/85 text-foreground";

const glyph = (status: PhotoStatus): ReactElement => {
  switch (status.kind) {
    case "failed":
      return (
        <Badge variant="error" className="size-6 p-0 [&>svg]:size-[18px]">
          <IconAlert size={18} />
        </Badge>
      );
    case "sent":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <IconCheck size={16} />
        </span>
      );
    case "waiting":
      return (
        <span className={PLATE}>
          <IconWifiOff size={18} />
        </span>
      );
    case "sending":
    case "reducing":
      return (
        <span className={PLATE}>
          {status.kind === "sending" && status.progress !== undefined ? (
            /* the value is the one the sending has (D83), not one made up to look busy */
            <ProgressRing value={Math.round(status.progress * 100)} className="size-6" />
          ) : (
            <Spinner className="size-5" />
          )}
        </span>
      );
  }
};

/** A tile has the room for words, a small picture has not: the status cell or the record's line says them there. */
const words = (status: PhotoStatus): string | undefined => {
  switch (status.kind) {
    case "failed":
      return m.record_photo_not_up();
    case "waiting":
      return m.record_photo_goes_later();
    case "sending":
      return status.progress === undefined
        ? m.record_photo_uploading()
        : m.record_photo_percent({ percent: Math.round(status.progress * 100) });
    case "reducing":
      return m.record_photo_reducing();
    case "sent":
      return undefined;
    default:
      status satisfies never;
      return undefined;
  }
};

/**
 * The mark over one photo's picture, the same wherever the photo is drawn: a turning ring while it is made small or
 * waits its turn, a ring that fills while its files go, the sign of no connection, a check for the 3 seconds after it
 * has gone up, and the red `!` of one that did not get on. The photo's own name says it to a reader.
 */
export function PhotoStatusMark({ status, size }: PhotoStatusMarkProps) {
  const said = status === undefined || size !== "tile" ? undefined : words(status);
  return (
    <span
      aria-hidden
      data-slot="photo-mark"
      data-mark={status?.kind}
      className={cx(
        "pointer-events-none absolute inset-0 rounded-chip transition-colors duration-fast motion-reduce:transition-none",
        status !== undefined &&
          status.kind !== "sent" &&
          status.kind !== "reducing" &&
          "bg-background/40",
      )}
    >
      <Fade inline face={status?.kind ?? false} className="size-full [&>span]:size-full">
        {status !== undefined && (
          <span className="flex size-full flex-col items-center justify-center gap-1">
            {glyph(status)}
            {said !== undefined && (
              <span className="tabular rounded-full bg-background/85 px-2 py-0.5 text-center text-caption break-keep text-foreground">
                {said}
              </span>
            )}
          </span>
        )}
      </Fade>
    </span>
  );
}
