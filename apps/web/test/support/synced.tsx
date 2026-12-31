import type { ReactNode } from "react";
import { SyncProvider } from "~/shared/sync/index.ts";

/** A screen of the shell, under the shell's sync with nothing listening: what a test that is not written in JSX draws. */
export const synced = (screen: ReactNode) => (
  <SyncProvider onChange={async () => {}} onWrite={async () => {}}>
    {screen}
  </SyncProvider>
);
