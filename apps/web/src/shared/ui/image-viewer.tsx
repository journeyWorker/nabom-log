import { motion } from "motion/react";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "../lib/classes/index.ts";
import { IconChevronLeft, IconChevronRight, IconClose } from "./art/index.ts";
import { Pressable } from "./button.tsx";
import { FullLayer } from "./full-layer.tsx";
import { IconButton } from "./icon-button.tsx";

/** A slide this far to the side (px), or this fast (px/s), goes to the next or the one before. */
const SWIPE_PX = 56;
const SWIPE_SPEED = 400;

export interface ImageViewerLabels {
  /** The layer's name for a reader. */
  readonly viewer: string;
  readonly close: string;
  readonly prev: string;
  readonly next: string;
  /** `3장 중 2번째`: said when the picture changes. */
  readonly position: (n: number, total: number) => string;
  /** The name of a small picture of the strip (`사진 2 보기`). */
  readonly thumb: (n: number) => string;
}

/**
 * Avara's `image-viewer` (slider, with the thumbnails strip), in a `FullLayer`: one picture large, `닫기` at the head with
 * what the screen adds beside it (`actions`: `떼기`), and the way to the others. It is slid sideways (or ‹ ›, or the arrow
 * keys) to the next or the one before; it does not wrap. Under the picture the dots say where it is, and from 640px a
 * strip of the small pictures stands there instead, the one shown marked (`selected-mark`). A single picture has no
 * ‹ ›, no dots and no strip: there is nowhere to go. Avara's zoom lens, its lightbox and its blur are not taken. Reduced
 * motion: the picture changes at once and the slide does not follow the finger.
 */
export function ImageViewer({
  open,
  count,
  index,
  onIndexChange,
  onClose,
  actions,
  labels,
  above = false,
  appear,
  renderImage,
  renderThumb,
}: {
  readonly open: boolean;
  readonly count: number;
  readonly index: number;
  readonly onIndexChange: (index: number) => void;
  readonly onClose: () => void;
  readonly actions?: ReactNode;
  readonly labels: ImageViewerLabels;
  /** Over a page (`FullLayer` `above`). */
  readonly above?: boolean;
  /** Comes in although it is open when it is first drawn (`FullLayer` `appear`). */
  readonly appear?: boolean | undefined;
  /** The picture `at`, as large as its place lets it be. */
  readonly renderImage: (at: number) => ReactNode;
  /** The picture `at`, small and square, for the strip. */
  readonly renderThumb: (at: number) => ReactNode;
}) {
  const many = count > 1;
  const go = (by: -1 | 1): void => {
    const to = index + by;
    if (to >= 0 && to < count) onIndexChange(to);
  };
  const keys = (event: KeyboardEvent): void => {
    if (event.key === "ArrowLeft") go(-1);
    else if (event.key === "ArrowRight") go(1);
  };
  return (
    <FullLayer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      above={above}
      appear={appear}
      aria-label={labels.viewer}
      onKeyDown={keys}
      className="h-dvh w-full bg-background outline-none"
    >
      <div data-slot="image-viewer" className="mx-auto flex h-dvh max-w-3xl flex-col">
        <div className="flex h-row shrink-0 items-center justify-between gap-2 px-2">
          <IconButton label={labels.close} variant="ghost" onClick={onClose}>
            <IconClose />
          </IconButton>
          {many && (
            <>
              {/* what is seen and what is heard are side by side, not one inside the other: the live region holds the sentence alone, and says it without leaning on a reader leaving out the hidden counter inside it */}
              <span aria-hidden className="tabular text-label text-muted-foreground">
                {index + 1} / {count}
              </span>
              <span aria-live="polite" className="sr-only">
                {labels.position(index + 1, count)}
              </span>
            </>
          )}
          <div className="flex min-w-target items-center justify-end gap-1">{actions}</div>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-margin">
          <motion.div
            key={index}
            drag={many ? "x" : false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            dragSnapToOrigin
            onDragEnd={(_event, info) => {
              if (info.offset.x <= -SWIPE_PX || info.velocity.x <= -SWIPE_SPEED) go(1);
              else if (info.offset.x >= SWIPE_PX || info.velocity.x >= SWIPE_SPEED) go(-1);
            }}
            data-slot="image-viewer-picture"
            className="flex h-full w-full touch-pan-y items-center justify-center"
          >
            {renderImage(index)}
          </motion.div>
          {many && index > 0 && (
            <IconButton
              label={labels.prev}
              onClick={() => go(-1)}
              className="absolute top-1/2 left-3 -translate-y-1/2 shadow-raised"
            >
              <IconChevronLeft />
            </IconButton>
          )}
          {many && index < count - 1 && (
            <IconButton
              label={labels.next}
              onClick={() => go(1)}
              className="absolute top-1/2 right-3 -translate-y-1/2 shadow-raised"
            >
              <IconChevronRight />
            </IconButton>
          )}
        </div>
        <div className="flex min-h-row shrink-0 items-center justify-center px-margin pb-[max(env(safe-area-inset-bottom),1rem)]">
          {many && (
            <>
              <span aria-hidden className="flex gap-2 sm:hidden">
                {Array.from({ length: count }, (_, at) => (
                  <span
                    key={at}
                    className={cn(
                      "h-2 rounded-full transition-[width] duration-base ease-enter motion-reduce:transition-none",
                      at === index ? "w-6 bg-brand" : "w-2 bg-muted",
                    )}
                  />
                ))}
              </span>
              <ul className="hidden gap-2 overflow-x-auto py-1 sm:flex">
                {Array.from({ length: count }, (_, at) => (
                  <li key={at} className="shrink-0">
                    <Pressable
                      aria-label={labels.thumb(at + 1)}
                      aria-current={at === index ? "true" : undefined}
                      onClick={() => onIndexChange(at)}
                      className={cn(
                        "block size-16 overflow-hidden rounded-chip p-0.5",
                        at === index ? "selected-mark" : "opacity-70 hover:opacity-100",
                      )}
                    >
                      {renderThumb(at)}
                    </Pressable>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </FullLayer>
  );
}
