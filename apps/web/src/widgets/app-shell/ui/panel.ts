import { cx } from "~/shared/lib/classes/index.ts";

/**
 * The paper every tab's screen is drawn on, the shell's and the app's first frame's alike: the screen's width (the whole
 * window for a screen that lays out its own columns), the room for the tabs at its foot, and from 600px the room over
 * its head (`--spacing-head-room`), so the head of every tab stands in the same place and does not move when the tab
 * changes (C-16). A screen that stands as a dialog from 600px has its own edge and no such room.
 */
export const panelClass = (fills: boolean, dialog = false): string =>
  cx(
    "mx-auto flex min-h-dvh flex-col pb-above-bar",
    !dialog && "two:pt-head-room",
    fills ? "w-full" : "max-w-md two:max-w-[560px]",
  );
