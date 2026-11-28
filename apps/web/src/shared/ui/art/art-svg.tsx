import type { ReactNode } from "react";

/**
 * Props every art component shares.
 * Decorative by default (`aria-hidden`); pass `title` when the drawing carries meaning.
 */
export type ArtProps = {
  /** Rendered width and height in px. */
  size?: number | undefined;
  className?: string | undefined;
  /** Accessible name. Setting it makes the drawing an image instead of decoration. */
  title?: string | undefined;
};

type ArtSvgProps = {
  viewBox: string;
  width: number;
  height: number;
  className?: string | undefined;
  title?: string | undefined;
  children: ReactNode;
};

/** Shared `<svg>` shell: size, accessibility, and no focus ring surprises on old Safari. */
export function ArtSvg({ viewBox, width, height, className, title, children }: ArtSvgProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      width={width}
      height={height}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}
