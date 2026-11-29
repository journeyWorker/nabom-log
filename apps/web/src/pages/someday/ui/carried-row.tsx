import { createPortal } from "react-dom";
import type { Point } from "~/entities/plan-item/index.ts";

/** The row that is carried, under the finger: its title on a card that does not take the press. */
export function CarriedRow({ title, point }: { readonly title: string; readonly point: Point }) {
  return createPortal(
    <div
      aria-hidden
      data-slot="carried-row"
      style={{ left: point.x, top: point.y }}
      className="pointer-events-none fixed z-50 max-w-64 -translate-x-1/2 -translate-y-1/2 truncate rounded-surface bg-card px-4 py-3 text-body font-bold shadow-overlay ring-1 ring-border"
    >
      {title}
    </div>,
    document.body,
  );
}
