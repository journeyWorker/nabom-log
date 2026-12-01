import { useState } from "react";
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
 * or the big one. `waiting` is a photo that has not gone up: its file is what the device still holds, and it is drawn from there. A
 * picture that cannot be opened is a tile of the paper's own tone, so a row of photos keeps its shape, with a mark and,
 * where the tile has the room, the words of why: no connection (the photo is on the server and shows when the
 * connection is back) or it could not be opened. Each time the connection comes back the picture is asked for again, as
 * a new element: the browser does not ask again for one that failed. `size` is a circle-sized
 * square from the list of sizes, `fill` for the width of what holds it, or `natural` for the big picture as large as
 * what holds it lets it be, with the small one under it until the big one has come (the way a picture comes in steps).
 */
export function PhotoThumb({
  photoId,
  size,
  variant = "thumbnail",
  waiting = false,
  alt,
  className,
}: {
  readonly photoId: string;
  readonly size: FaceSize | "fill" | "natural";
  readonly variant?: "thumbnail" | "image";
  readonly waiting?: boolean;
  /** What the picture is for a reader; none leaves it to what is beside it. */
  readonly alt?: string;
  readonly className?: string;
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
  const src = waiting ? local : photoFileUrl(photoId, variant);
  const [unread, setUnread] = useState<Unread | undefined>(undefined);
  /* the address of the big picture that has come (`natural`): it is shown over the small one from then */
  const [loaded, setLoaded] = useState<string | undefined>(undefined);
  const square =
    size === "natural"
      ? "w-40 aspect-square"
      : size === "fill"
        ? "aspect-square w-full"
        : FACE_BOX[size];
  const box = cx(square, "shrink-0 overflow-hidden rounded-chip bg-muted", className);
  /* the device's own picture is being made ready (an address is made after the first frame): the place is held, and says nothing yet */
  if (src === undefined && waiting) return <span aria-hidden className={cx(box, "block")} />;
  /* a picture that could not be opened is asked for again when the connection has come back since: the img is drawn anew */
  const failed =
    unread !== undefined && unread.src === src && unread.returns === returns ? unread : undefined;
  if (src === undefined || failed !== undefined) {
    const offline = failed?.offline === true;
    const words = offline ? m.record_photo_offline() : m.record_photo_load_failed();
    /* a tile as small as a face has room for the mark only */
    const spoken = typeof size !== "number" || size > 64;
    return (
      <span
        role="img"
        aria-label={words}
        className={cx(
          box,
          "flex flex-col items-center justify-center gap-1 px-1 text-center text-muted-foreground",
        )}
      >
        {offline ? <IconWifiOff size={20} /> : <IconPhoto size={20} />}
        {spoken && <span className="text-caption break-keep">{words}</span>}
      </span>
    );
  }
  /* the big picture over the small one, which the album and the day have shown already (the browser keeps it): the small
     one is there at once, as large as the big one will be, and the big one comes over it in 150ms when it has come, in
     the same box, so nothing moves */
  if (size === "natural") {
    const under = waiting ? small : photoFileUrl(photoId, "thumbnail");
    const sharp = loaded === src;
    return (
      <span data-slot="photo-large" className={cx("relative block size-full", className)}>
        {under !== undefined && (
          <img
            src={under}
            alt=""
            aria-hidden
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full object-contain"
          />
        )}
        <img
          src={src}
          alt={alt ?? ""}
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={() => {
            setUnread(undefined);
            setLoaded(src);
          }}
          onError={() => setUnread({ src, offline: !navigator.onLine, returns })}
          className={cx(
            "absolute inset-0 size-full object-contain transition-opacity duration-fast ease-out motion-reduce:transition-none",
            sharp ? "opacity-100" : "opacity-0",
          )}
        />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt ?? ""}
      loading="lazy"
      decoding="async"
      draggable={false}
      onLoad={() => setUnread(undefined)}
      onError={() => setUnread({ src, offline: !navigator.onLine, returns })}
      className={cx(box, "object-cover")}
    />
  );
}
