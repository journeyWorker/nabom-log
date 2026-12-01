import { createPortal } from "react-dom";
import type { Point } from "../model/axis-point.ts";

/** The row that is carried out of its list, under the finger: its title on a card that does not take the press (D100 F6). */
export function CarriedRow({ title, point }: { readonly title: string; readonly point: Point }) {
  return createPortal(
    <div
      aria-hidden
      data-slot="carried-row"
      /* fixed and moved by transform: out of the page's flow, it scrolls nothing and moves nothing as it follows the finger */
      style={{ transform: `translate3d(${point.x}px, ${point.y}px, 0)` }}
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-64 -translate-x-1/2 -translate-y-1/2 truncate rounded-surface bg-card px-4 py-3 text-body font-bold shadow-overlay ring-1 ring-border"
    >
      {title}
    </div>,
    document.body,
  );
}
