/**
 * The widths where the window changes its class (Material 3's window size classes, D54·D59). The layout (`window-class.ts`)
 * and the telemetry's `screen_class` read them here, so what is counted as `expanded` is what is drawn as expanded.
 * (`app/styles/index.css` writes 840px in its own variants, since a CSS at-rule cannot read a constant.)
 */
export const MEDIUM_FROM = 600;
export const EXPANDED_FROM = 840;
