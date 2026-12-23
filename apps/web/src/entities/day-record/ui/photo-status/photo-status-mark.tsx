import type { ReactNode } from "react";
import type { PhotoStatus } from "~/shared/outbox/index.ts";

export interface PhotoStatusMarkProps {
  readonly status: PhotoStatus;
  /** What it stands on: the 44px photo of a day's row, a tile of the grid, the 56px picture of a record line. */
  readonly size: "thumb" | "tile" | "line";
}

/** The mark over one photo's picture. */
export const PhotoStatusMark: (props: PhotoStatusMarkProps) => ReactNode = () => null;
