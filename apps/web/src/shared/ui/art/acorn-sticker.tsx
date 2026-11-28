import { ArtSvg, type ArtProps } from "./art-svg.tsx";

const CAP =
  "M5.5 16C5.5 10 9.8 7.6 16 7.6C22.2 7.6 26.5 10 26.5 16C26.5 17.1 25.9 17.6 25 17.6L7 17.6C6.1 17.6 5.5 17.1 5.5 16Z";
const BODY = "M7.6 17C7.6 24 11 27.6 16 28.6C21 27.6 24.4 24 24.4 17Z";
const STEM = "M16 7.8C16 6 16.8 4.9 18.4 4.4";

const PEN = "var(--pen)";
const EDGE = "var(--sticker-edge)";
/* Not tokens yet: the bonus acorn browns. Fallbacks keep it correct until they are. */
const CAP_FILL = "var(--acorn-cap)";
const BODY_FILL = "var(--acorn-body)";

/**
 * Bonus sticker: a die-cut acorn with a dot-eyed, omega-mouthed face.
 * Flat colors, pen-colored outline, white edge, no shadow.
 */
export function AcornSticker({ size = 32, className, title }: ArtProps) {
  return (
    <ArtSvg viewBox="0 0 32 32" width={size} height={size} className={className} title={title}>
      <g fill={EDGE} stroke={EDGE} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <path d={CAP} />
        <path d={BODY} />
        <path d={STEM} fill="none" strokeWidth="7.4" />
      </g>
      <path d={STEM} fill="none" stroke={PEN} strokeWidth="2.4" strokeLinecap="round" />
      <path d={BODY} fill={BODY_FILL} stroke={PEN} strokeWidth="1.1" strokeLinejoin="round" />
      <path d={CAP} fill={CAP_FILL} stroke={PEN} strokeWidth="1.1" strokeLinejoin="round" />
      <path
        d="M10.6 12.6Q12 13.8 13.4 12.6M14.9 11.4Q16.3 12.6 17.7 11.4M19 12.6Q20.4 13.8 21.8 12.6"
        fill="none"
        stroke={PEN}
        strokeOpacity="0.45"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <circle cx="12.4" cy="21.8" r="1.2" fill={PEN} />
      <circle cx="19.6" cy="21.8" r="1.2" fill={PEN} />
      <path
        d="M14.4 24Q15.2 25.1 16 24Q16.8 25.1 17.6 24"
        fill="none"
        stroke={PEN}
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </ArtSvg>
  );
}
