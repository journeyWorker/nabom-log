import { ArtSvg, type ArtProps } from "./art-svg.tsx";

export type PenArrowVariant = {
  viewBox: "0 0 40 16";
  /** Shaft: one open stroke drawn left to right, ending at the tip. */
  shaft: string;
  /** Arrow head, first stroke: from outside toward the tip. */
  headA: string;
  /** Arrow head, second stroke: from outside toward the tip. */
  headB: string;
};

/**
 * Three hand-written arrows with different wobble. Every path is open, single-stroke, fill none,
 * so each can be animated on its own with `pathLength` 0 to 1. Draw with stroke 2, round caps.
 */
export const PEN_ARROW_VARIANTS = [
  {
    viewBox: "0 0 40 16",
    shaft: "M2.5 9.2C8 7.4 13 10.2 19.5 8.6C25 7.3 31 9 37 8.2",
    headA: "M31.6 3.4C33.4 5.2 35.3 6.8 37.4 8.2",
    headB: "M31.2 13.4C33.2 11.8 35.2 10 37.4 8.2",
  },
  {
    viewBox: "0 0 40 16",
    shaft: "M3 6.8C9 8.6 15 6.6 21.5 8.4C27 9.9 32 8.6 36.8 9",
    headA: "M30.8 3.8C33 4.8 35.2 7.2 37.2 9",
    headB: "M32.4 14.2C33.9 12.6 35.6 10.6 37.2 9",
  },
  {
    viewBox: "0 0 40 16",
    shaft: "M2 8.8C6 5.8 9 11 14 9C18.5 7.2 22 10.2 27 8.2C30 7 33.5 7.6 36.4 7.4",
    headA: "M30.2 2.8C32.6 3.8 34.8 5.4 36.8 7.4",
    headB: "M31 12.2C33 11.4 35 9.6 36.8 7.4",
  },
] as const satisfies readonly PenArrowVariant[];

export type PenArrowProps = Omit<ArtProps, "size"> & {
  variant: 0 | 1 | 2;
  /** Width in px; height follows the 40:16 box. */
  size?: number | undefined;
};

/** Static, fully drawn pen arrow. Motion is layered on by the caller using the variant paths. */
export function PenArrow({ variant, size = 40, className, title }: PenArrowProps) {
  const v = PEN_ARROW_VARIANTS[variant];
  return (
    <ArtSvg
      viewBox={v.viewBox}
      width={size}
      height={(size * 16) / 40}
      className={className}
      title={title}
    >
      <g
        fill="none"
        stroke="var(--pen)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={v.shaft} />
        <path d={v.headA} />
        <path d={v.headB} />
      </g>
    </ArtSvg>
  );
}
