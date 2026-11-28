import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { m } from "~/shared/i18n/index.ts";
import { Banner } from "~/shared/ui/index.ts";
import { queryClient } from "./query-client.ts";
import { router } from "./router.tsx";
import type { DeviceStart } from "./start-device.ts";

/**
 * Movement follows the device's reduced-motion setting; a state change always shows. When the device's store could not
 * be used as the app opened (`start`), the one line that says why and what to do sits above every screen.
 */
export function Providers({ start = "ready" }: { readonly start?: DeviceStart }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        {start === "held" && (
          <div className="pt-safe">
            <div className="mx-auto max-w-md px-page pt-2">
              <Banner tone="warning" role="status">
                {m.sync_store_held()}
              </Banner>
            </div>
          </div>
        )}
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
