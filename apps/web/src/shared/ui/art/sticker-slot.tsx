import { ArtSvg, type ArtProps } from "./art-svg.tsx";

/**
 * Dotted empty circle: the place a sticker will go. Transparent inside.
 * Outer diameter equals `StickerDisc` at the same `size` (r 15 + half of stroke 2 = 16).
 * `pathLength` 96 with a 2/6 dash gives exactly 12 even dashes.
 */
export function StickerSlot({ size = 28, className, title }: ArtProps) {
  return (
    <ArtSvg viewBox="0 0 32 32" width={size} height={size} className={className} title={title}>
      <circle
        cx="16"
        cy="16"
        r="15"
        fill="none"
        stroke="var(--muted-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength="96"
        strokeDasharray="2 6"
      />
    </ArtSvg>
  );
}
