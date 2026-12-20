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

/**
 * The window of a dialog: from 600px a screen the person entered from a tab (`opensAsDialog`) stands as a dialog over the
 * scrim, 560px wide and 80% of the height at most, in the middle across and a tenth of the window from the top. It is
 * half the window tall at the least (420px at the most for that floor), so a short screen stands as a page-sized card
 * and not as a strip hanging from the top (P-1 of the design review of #118/#119). Its top is held there whatever it holds, so its head does not move when what is read makes it taller or shorter (D144). It is
 * the same screen as the one under 600px, drawn by style alone, so what was written in it is there when the window is
 * folded or unfolded. From 840px the scrim starts at the side navigation's edge, as a form's does (`PageShell`): the tabs
 * beside a dialog are pressed as they are beside a form (J-3 of the design review of 2026.12.02-7); under it the bar is
 * under the scrim. A form opened over the dialog (the form of one emotion over 감정 관리) brings its own scrim, over the
 * dialog: the dialog's is let go meanwhile, so the window is darkened once and the dialog under the form with it (C-25).
 * In the dark a dialog's frame is edged with a line (`modal-edge`), so the one under the scrim stays whole and the one
 * over it parts from what is behind (C-27, D127). The shell and the app's first frame draw it alike, so the dialog the
 * frame puts up is where the screen stands in it.
 */
export const DIALOG_BACKDROP =
  "two:fixed two:inset-0 expanded:left-rail two:pl-0 two:z-40 two:flex two:items-start two:justify-center two:pt-[10dvh] two:bg-stage-overlay two:has-[[data-scrim]]:bg-transparent";
export const DIALOG_PANEL =
  "two:min-h-[min(50dvh,420px)] two:w-[560px] two:max-h-[80dvh] two:max-w-[560px] two:overflow-y-auto two:rounded-sheet two:bg-background two:pb-0 two:shadow-xl two:ring-1 two:ring-modal-edge";
