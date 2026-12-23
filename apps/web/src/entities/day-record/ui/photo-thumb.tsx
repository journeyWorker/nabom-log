import { Fade, ImageFade } from "~/shared/ui/motion/index.ts";
import { Fragment, useState } from "react";
import { photoFileUrl } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { useConnectionReturns } from "~/shared/lib/window/index.ts";
import { usePendingPhotoUrl } from "~/shared/outbox/index.ts";
import { IconPhoto, IconWifiOff } from "~/shared/ui/art/index.ts";
import { FACE_BOX, type FaceSize } from "./emotion-face.tsx";

/** A picture the browser could not open: whether the device had no connection when it tried, and how many times the connection had come back by then. */
interface Unread {
  readonly src: string;
  readonly offline: boolean;
  readonly returns: number;
}

/**
 * A photo of the person: the small picture (`GET /v1/photos/{id}/thumbnail`, which only its owner's session opens)
 * or the big one. `waiting` is a photo that has not gone up: its file is what the device still holds, and it is drawn from there
 * (one `sent` since, whose file the device let go of before it was read, is drawn from the server). A
 * picture that cannot be opened is a tile of the paper's own tone, so a row of photos keeps its shape, with a mark and,
 * where the tile has the room, the words of why: no connection (the photo is on the server and shows when the
 * connection is back) or it could not be opened. Each time the connection comes back the picture is asked for again, as
 * a new element: the browser does not ask again for one that failed. `size` is a circle-sized
 * square from the list of sizes, `fill` for the width of what holds it, or `natural` for the big picture as large as
 * what holds it lets it be, with the small one under it until the big one has come (the way a picture comes in steps).
 * When a waiting photo has gone up, the picture from the device stays until the server's has come; another photo has
 * elements of its own, so nothing of the one before stays.
 */
export function PhotoThumb({
  photoId,
  size,
  variant = "thumbnail",
  waiting = false,
  sent = false,
  alt,
  className,
}: {
  readonly photoId: string;
  readonly size: FaceSize | "fill" | "natural";
  readonly variant?: "thumbnail" | "image";
  readonly waiting?: boolean;
  /** The server has a `waiting` photo now. */
  readonly sent?: boolean;
  /** What the picture is for a reader; none leaves it to what is beside it. */
  readonly alt?: string;
  readonly className?: string | undefined;
}) {
  const viewer = useViewer().data?.id;
  const local = usePendingPhotoUrl(
    viewer,
    photoId,
    variant === "image" ? "image" : "thumbnail",
    waiting,
  );
  /* the small picture of a waiting photo, under its big one while that is read (`natural`) */
  const small = usePendingPhotoUrl(viewer, photoId, "thumbnail", waiting && size === "natural");
  const returns = useConnectionReturns();
  const fromDevice = waiting && !(sent && local === null);
  const src = fromDevice ? (local ?? undefined) : photoFileUrl(photoId, variant);
  const [unread, setUnread] = useState<Unread | undefined>(undefined);
  const box =
    size === "natural" ? "size-full" : size === "fill" ? "aspect-square w-full" : FACE_BOX[size];
  const pending = src === undefined && fromDevice;
  const failed =
    unread !== undefined && unread.src === src && unread.returns === returns ? unread : undefined;
  const unavailable = src === undefined || failed !== undefined;
  const offline = failed?.offline === true;
  const words = offline ? m.record_photo_offline() : m.record_photo_load_failed();
  const under =
    size !== "natural"
      ? undefined
      : fromDevice
        ? (small ?? undefined)
        : photoFileUrl(photoId, "thumbnail");
  return (
    <span
      data-slot={size === "natural" ? "photo-large" : undefined}
      className={cx(
        "relative block shrink-0 overflow-hidden rounded-chip bg-muted",
        box,
        className,
      )}
    >
      <Fade
        inline
        face={pending ? false : unavailable ? (offline ? "offline" : "unread") : "photo"}
        className="block size-full [&>span]:size-full"
      >
        {unavailable ? (
          <span
            role="img"
            aria-label={words}
            className="flex size-full flex-col items-center justify-center gap-1 px-1 text-center text-muted-foreground"
          >
            {offline ? <IconWifiOff size={20} /> : <IconPhoto size={20} />}
            {(typeof size !== "number" || size > 64) && (
              <span className="text-caption break-keep">{words}</span>
            )}
          </span>
        ) : (
          /* no `decoding="async"` on either: it would let the frame that changes the picture be painted with neither */
          <Fragment key={photoId}>
            {under !== undefined && (
              <ImageFade
                src={under}
                alt=""
                aria-hidden
                draggable={false}
                className="absolute inset-0 size-full object-contain"
              />
            )}
            <ImageFade
              src={src}
              alt={alt ?? ""}
              loading={size === "natural" ? "eager" : "lazy"}
              draggable={false}
              onLoad={() => setUnread(undefined)}
              onError={() => setUnread({ src, offline: !navigator.onLine, returns })}
              className={cx(
                "size-full",
                size === "natural" ? "absolute inset-0 object-contain" : "object-cover",
              )}
            />
          </Fragment>
        )}
      </Fade>
    </span>
  );
}
