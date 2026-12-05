import { Outlet, useCanGoBack, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useDayStartSync } from "~/features/weather/index.ts";
import { cx } from "~/shared/lib/classes/index.ts";
import { useDayStart } from "~/shared/lib/day/index.ts";
import { useRememberFocusedOpener, useRestoreOpenerOnReturn } from "~/shared/lib/opener-focus.ts";
import { ESCAPE_RANK, useEscape, useWindowClass } from "~/shared/lib/window/index.ts";
import { cancelTouched, readLacking, SyncProvider } from "~/shared/sync/index.ts";
import { Fade } from "~/shared/ui/motion/index.ts";
import { TABS } from "../model/tabs.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DeviceStatus } from "./device-status.tsx";
import { Navigation } from "./tab-bar.tsx";
import { panelClass } from "./panel.ts";

/**
 * The window of a dialog: from 600px a screen the person entered from a tab (`opensAsDialog`) stands in the middle of
 * the window as a dialog, 560px wide and 80% of the height at most, over the scrim. It is the same screen as the one
 * under 600px, drawn by style alone, so what was written in it is there when the window is folded or unfolded. From
 * 840px the scrim starts at the side navigation's edge, as a form's does (`PageShell`): the tabs beside a dialog are
 * pressed as they are beside a form (J-3 of the design review of 2026.12.02-7); under it the bar is under the scrim.
 * A form opened over the dialog (the form of one emotion over 감정 관리) brings its own scrim, over the dialog: the
 * dialog's is let go meanwhile, so the window is darkened once and the dialog under the form with it (C-25). In the
 * dark a dialog's frame is edged with a line (`modal-edge`), so the one under the scrim stays whole and the one over it
 * parts from what is behind (C-27, D127).
 */
const DIALOG_BACKDROP =
  "two:fixed two:inset-0 expanded:left-rail two:pl-0 two:z-40 two:flex two:items-center two:justify-center two:bg-scrim two:has-[[data-scrim]]:bg-transparent";
const DIALOG_PANEL =
  "two:min-h-0 two:w-[560px] two:max-h-[80dvh] two:max-w-[560px] two:overflow-y-auto two:rounded-sheet two:bg-background two:pb-0 two:shadow-modal two:ring-1 two:ring-modal-edge";

/**
 * A dialog is left with Esc, back to where it was opened from (the first screen of the tab that stands when there is
 * nothing behind it). It is the last of the chain (D107): a layer of its own that is open over it (a sheet, a question)
 * takes Esc first.
 */
function useDialogEscape(active: boolean, home: string): void {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  useEscape(ESCAPE_RANK.screen, active, () => {
    if (canGoBack) router.history.back();
    else void router.navigate({ to: home });
  });
}

/** How long a dialog's screen is given to be drawn (it is loaded when it is first asked for), in frames. */
const FRAMES = 60;

/**
 * A dialog that opens takes the focus to its name, so a reader starts there and Tab goes round inside it. The name may be
 * drawn twice (the frame shown while the screen loads, then the screen), so for about a second the focus is put on the
 * name again when it has been lost to the page; a focus that is on a field or a button of the dialog is left alone.
 */
function useDialogFocus(
  active: boolean,
  path: string,
  panel: React.RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active) return undefined;
    let frame = 0;
    let tries = 0;
    const find = (): void => {
      const title = panel.current?.querySelector<HTMLElement>("h1");
      const held = document.activeElement;
      const lost =
        held === null || held === document.body || panel.current?.contains(held) !== true;
      if (title !== null && title !== undefined && lost) title.focus({ preventScroll: true });
      if ((tries += 1) < FRAMES) frame = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(frame);
  }, [active, path, panel]);
}

/** The frame of every signed-in screen: what is true about the writes, the screen, the tabs. */
export function AppShell() {
  const client = useQueryClient();
  // after the server applied writes the reads that lack one are read again (the open ones now, the others when they open), and a read of what a write touches that was under way is dropped. The two are the same functions at every render: the sync restarts what it does when they change
  const invalidate = useCallback(
    (refused: ReadonlyArray<string>) => readLacking(client, refused),
    [client],
  );
  const cancel = useCallback((operation: string) => cancelTouched(client, operation), [client]);
  useDayStartSync();
  const dayStart = useDayStart();
  const tabs = useTabs();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { nav, columns } = useWindowClass();
  const wide = nav === "rail";
  useRememberFocusedOpener();
  useRestoreOpenerOnReturn();
  const asDialog = tabs.dialog && columns >= 2;
  const panel = useRef<HTMLDivElement>(null);
  useDialogEscape(asDialog, TABS.find((tab) => tab.id === tabs.lit)?.root ?? "/day");
  useDialogFocus(asDialog, pathname, panel);
  return (
    <SyncProvider onChange={invalidate} onWrite={cancel}>
      <DeviceStatus>
        <Navigation tabs={tabs} wide={wide} where="side" />
        <div className={cx(wide && "pl-rail", tabs.dialog && DIALOG_BACKDROP)}>
          <div
            ref={panel}
            className={cx(panelClass(tabs.fills, tabs.dialog), tabs.dialog && DIALOG_PANEL)}
          >
            {/* the hour the day begins at changed (chosen here or on another device): every screen is drawn for the new today */}
            <Fade face={String(dayStart)} className="h-full [&>div]:h-full">
              <Outlet />
            </Fade>
          </div>
        </div>
        <Navigation tabs={tabs} wide={wide} where="under" covered={asDialog} />
      </DeviceStatus>
    </SyncProvider>
  );
}
