import { useState } from "react";
import { photoFileUrl } from "~/shared/api/index.ts";
import { m } from "~/shared/i18n/index.ts";
import { useViewer } from "~/shared/auth/index.ts";
import { cx } from "~/shared/lib/cx.ts";
import { usePendingPhotoUrl } from "~/shared/outbox/index.ts";
import { FACE_BOX, type FaceSize } from "./emotion-face.tsx";

/**
 * A photo of the person: the small picture (`GET /v1/photos/{id}/thumbnail`, which only its owner's session opens)
 * or the big one. `waiting` is a photo that has not gone up: its file is what the device still holds, and it is drawn from there. A
 * picture that cannot be opened is a tile of the paper's own tone with its own label, so a row of photos keeps its
 * shape. `size` is a circle-sized square from the list of sizes, `fill` for the width of what holds it, or `natural`
 * for the picture as it is, as large as what holds it lets it be.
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
  const local = usePendingPhotoUrl(
    useViewer().data?.id,
    photoId,
    variant === "image" ? "image" : "thumbnail",
    waiting,
  );
  const src = waiting ? local : photoFileUrl(photoId, variant);
  const [failed, setFailed] = useState<string | undefined>(undefined);
  const square =
    size === "natural"
      ? "w-40 aspect-square"
      : size === "fill"
        ? "aspect-square w-full"
        : FACE_BOX[size];
  const box = cx(square, "shrink-0 overflow-hidden rounded-chip bg-muted", className);
  /* the device's own picture is being made ready (an address is made after the first frame): the place is held, and says nothing yet */
  if (src === undefined && waiting) return <span aria-hidden className={cx(box, "block")} />;
  if (src === undefined || failed === src)
    return (
      <span role="img" aria-label={m.record_photo_load_failed()} className={cx(box, "block")} />
    );
  return (
    <img
      src={src}
      alt={alt ?? ""}
      loading={size === "natural" ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      onError={() => setFailed(src)}
      className={
        size === "natural"
          ? cx("max-h-full max-w-full rounded-chip object-contain", className)
          : cx(box, "object-cover")
      }
    />
  );
}
