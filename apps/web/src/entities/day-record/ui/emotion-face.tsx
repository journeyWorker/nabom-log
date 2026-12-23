import { ImageFade } from "~/shared/ui/motion/index.ts";
import { DEFAULT_EMOTIONS, type EmotionState } from "@nabom/domain";
import { emotionCellFaces, emotionFaces } from "~/shared/brand/index.ts";
import { cn } from "~/shared/lib/classes/index.ts";
import { useEmotionList } from "../model/use-reads.ts";

/**
 * The sizes a face is drawn at, in px; no other. 20 is a calendar cell (`face-cell`, the same circle as a sticker),
 * 28 a row of a list (`sticker`), 44 the least a face that is pressed may be (`target`) and the chosen face of a day,
 * 52 a face of the choice (five to a row of the day page: `size-13` of the spacing scale, no name of its own), 64 the
 * face of a month (`target-large`), 160 the big face of the look back's choice (`size-40`; on a phone its tile is the height the step leaves, and the face is drawn smaller in it: D132). Up to 28 the head on its pastel circle is drawn (the hearts and flames of the full
 * face are too small to read there); from 44 on, the full face.
 */
export type FaceSize = 20 | 28 | 44 | 52 | 64 | 160;

export const FACE_BOX: Readonly<Record<FaceSize, string>> = {
  20: "size-face-cell",
  28: "size-sticker",
  44: "size-target",
  52: "size-13",
  64: "size-target-large",
  160: "size-40",
};
const EMOJI: Readonly<Record<FaceSize, string>> = {
  20: "text-caption",
  28: "text-body",
  44: "text-title",
  52: "text-display",
  64: "text-display",
  160: "text-display",
};

const builtinIndex = (emotion: EmotionState): number =>
  emotion.face === "builtin" ? DEFAULT_EMOTIONS.findIndex((each) => each.id === emotion.id) : -1;

/** The tile colour behind an emotion's face (`--emotion-1`…`16`): the ground of the face asset; an emotion the person added has none and is on the paper's light face (`card`), as its circle is. */
export const emotionTint = (emotion: EmotionState): string => {
  const index = builtinIndex(emotion);
  return index < 0 ? "var(--card)" : `var(--emotion-${index + 1})`;
};
/**
 * An emotion as a circle: the squirrel's face when it is one of the sixteen and still wears it, the emoji the person gave
 * it otherwise (a change of the emoji of one of the sixteen makes it an emoji). A hidden or deleted emotion is drawn as any other:
 * a day keeps the face it was given. `decorative` leaves the name to what is beside the face.
 */
export function EmotionFace({
  emotion,
  size,
  decorative = false,
  className,
}: {
  readonly emotion: EmotionState;
  readonly size: FaceSize;
  readonly decorative?: boolean;
  /** Classes of the caller's; a size among them takes the place of the size's own box (`cn`). */
  readonly className?: string | undefined;
}) {
  const index = builtinIndex(emotion);
  const faces = size <= 28 ? emotionCellFaces : emotionFaces;
  const face = index < 0 ? undefined : faces[index];
  if (face !== undefined)
    return (
      /* another emotion is another element: the face before is never left beside this one's name */
      <ImageFade
        key={emotion.id}
        src={face}
        alt={decorative ? "" : emotion.name}
        draggable={false}
        className={cn(FACE_BOX[size], "shrink-0 rounded-full object-cover", className)}
      />
    );
  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : emotion.name}
      aria-hidden={decorative ? true : undefined}
      className={cn(
        FACE_BOX[size],
        EMOJI[size],
        /* the paper's own light face with a thin rule, as the other faces' circles are pale: an emoji is drawn in its own colours, and on the green of `selected` a green or a pale one was lost (C-11 of the design review of 2026.12.02-7) */
        "flex shrink-0 items-center justify-center rounded-full bg-card leading-none ring-1 ring-border ring-inset select-none",
        className,
      )}
    >
      {emotion.emoji}
    </span>
  );
}

/**
 * The face of an emotion by its id (the `mood` of a day), once the list is read: a circle of the paper's own tone
 * until then, and for an id the list does not hold. It reads the list without the waiting writes; a screen that
 * draws many (a month) reads `useEmotions` once and draws `EmotionFace` from its `byId`.
 */
export function EmotionFaceById({
  emotionId,
  size,
  decorative = false,
  className,
}: {
  readonly emotionId: string;
  readonly size: FaceSize;
  readonly decorative?: boolean;
  readonly className?: string;
}) {
  const emotion = useEmotionList().data?.find((each) => each.id === emotionId);
  if (emotion !== undefined)
    return (
      <EmotionFace emotion={emotion} size={size} decorative={decorative} className={className} />
    );
  return (
    <span aria-hidden className={cn(FACE_BOX[size], "shrink-0 rounded-full bg-muted", className)} />
  );
}
