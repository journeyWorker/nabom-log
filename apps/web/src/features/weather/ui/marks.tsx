import { ArtSvg, type ArtProps } from "~/shared/ui/art/index.ts";

/** The marks of the weather, drawn as the icon set is: a 24px grid, stroke 2, round ends, the colour of the text. */
function Mark({ size = 14, className, children }: ArtProps & { children: React.ReactNode }) {
  return (
    <ArtSvg viewBox="0 0 24 24" width={size} height={size} className={className}>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </g>
    </ArtSvg>
  );
}

/** An umbrella: the rain a plan or a day has. */
export function UmbrellaMark(props: ArtProps) {
  return (
    <Mark {...props}>
      <path d="M3 12a9 9 0 0 1 18 0Z" />
      <path d="M12 12v6a2 2 0 0 0 4 0" />
    </Mark>
  );
}

/** A flake: the snow a day has. */
export function SnowMark(props: ArtProps) {
  return (
    <Mark {...props}>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
    </Mark>
  );
}
