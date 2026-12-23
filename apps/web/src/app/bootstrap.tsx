import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { useLayoutEffect } from "react";
import { m } from "~/shared/i18n/index.ts";
import { installLayerHistory } from "~/shared/lib/history/index.ts";
import { installSecondPressGuard } from "~/shared/lib/window/index.ts";
import { Alert } from "~/shared/ui/index.ts";
import { queryClient } from "./query-client.ts";
import { router } from "./router.tsx";
import type { DeviceStart } from "./start-device.ts";

/**
 * Movement follows the device's reduced-motion setting; a state change always shows. When the device's store could not
 * be used as the app opened (`start`), the one line that says why and what to do sits above every screen. A sheet, a
 * question or a layer over a screen has an entry of its own in the history while the app is drawn: the browser's and the
 * phone's back close it first (`installLayerHistory`). The second of two quick presses on one spot does not press what
 * the first brought there (`installSecondPressGuard`).
 */
export function Providers({ start = "ready" }: { readonly start?: DeviceStart }) {
  useLayoutEffect(() => installLayerHistory(router), []);
  useLayoutEffect(() => installSecondPressGuard(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        {start === "held" && (
          <div className="pt-safe">
            <div className="mx-auto max-w-md px-margin pt-2">
              <Alert tone="warning" role="status">
                {m.sync_store_held()}
              </Alert>
            </div>
          </div>
        )}
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
