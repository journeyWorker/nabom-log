import { useState } from "react";

/** The base text size over which the status cell and what stands around it are laid out anew. */
const LARGE_OVER_PX = 18;

/**
 * Whether the person's base text is over 18px, asked once as a screen opens: the status cell and what stands around it
 * are laid out for it.
 */
export const useLargeText: () => boolean = () =>
  useState(
    () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize) > LARGE_OVER_PX,
  )[0];
