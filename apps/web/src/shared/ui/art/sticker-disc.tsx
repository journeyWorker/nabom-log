import { ArtSvg, type ArtProps } from "./art-svg.tsx";

export type StickerCategory = "todo" | "appointment" | "anniversary" | "important" | "fixed";

const FILL: Record<StickerCategory, string> = {
  todo: "var(--kind-todo-mark)",
  appointment: "var(--kind-appointment-mark)",
  anniversary: "var(--kind-anniversary-mark)",
  important: "var(--kind-important-mark)",
  fixed: "var(--kind-fixed-mark)",
};

export type StickerDiscProps = ArtProps & { category: StickerCategory };

/**
 * Die-cut round sticker: white edge, flat category color, one faint gloss arc,
 * and a pale sprout engraved in the middle. No shadow; the shadow is CSS.
 * The outer diameter is the full `size`, same as `StickerSlot`.
 */
export function StickerDisc({ category, size = 28, className, title }: StickerDiscProps) {
  return (
    <ArtSvg viewBox="0 0 32 32" width={size} height={size} className={className} title={title}>
      <circle cx="16" cy="16" r="16" fill="var(--sticker-edge)" />
      <circle cx="16" cy="16" r="13.5" fill={FILL[category]} />
      <path
        d="M6.6 12.6A10 10 0 0 1 12.6 6.6"
        fill="none"
        stroke="var(--sticker-edge)"
        strokeOpacity="0.38"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g fill="var(--sticker-edge)" fillOpacity="0.92">
        <path d="M16 17C16 13.9 14 12.2 11 12.4C11 15.3 12.9 17.1 16 17Z" />
        <path d="M16 17C16 13.9 18 12.2 21 12.4C21 15.3 19.1 17.1 16 17Z" />
        <path d="M15.1 16.6H16.9V21.4Q16 22 15.1 21.4Z" />
      </g>
    </ArtSvg>
  );
}
