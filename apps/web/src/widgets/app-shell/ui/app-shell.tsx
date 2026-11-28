import { Outlet } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { cx } from "~/shared/lib/cx.ts";
import { useWide } from "~/shared/lib/use-wide.ts";
import { isOverlaidRead, SyncProvider } from "~/shared/sync/index.ts";
import { useTabs } from "../model/use-tabs.ts";
import { DeviceStatus } from "./device-status.tsx";
import { Navigation } from "./tab-bar.tsx";

/** The frame of every signed-in screen: what is true about the writes, the screen, the tabs. */
export function AppShell() {
  const client = useQueryClient();
  // after the server applied writes every read is read again once; a read that left before a write must not land over it.
  // The two are the same functions at every render: the sync restarts what it does when they change
  const invalidate = useCallback(async () => {
    await client.invalidateQueries();
    // a tab that was left keeps what it read; that is read again too, so what it shows (and what the device keeps) is not older than the write
    await client.refetchQueries({ type: "inactive", predicate: isOverlaidRead });
  }, [client]);
  const cancel = useCallback(() => client.cancelQueries(), [client]);
  const tabs = useTabs();
  const wide = useWide();
  return (
    <SyncProvider onChange={invalidate} onWrite={cancel}>
      <DeviceStatus>
        <Navigation tabs={tabs} wide={wide} where="side" />
        <div className={cx(wide && "pl-rail")}>
          <div className="mx-auto flex min-h-dvh max-w-md flex-col pb-above-bar">
            <Outlet />
          </div>
        </div>
        <Navigation tabs={tabs} wide={wide} where="under" />
      </DeviceStatus>
    </SyncProvider>
  );
}
