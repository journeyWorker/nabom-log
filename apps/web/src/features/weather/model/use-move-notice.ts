import { useNavigate } from "@tanstack/react-router";
import { placeAddress } from "~/entities/plan-item/index.ts";
import type { RainNotice } from "~/shared/api/index.ts";

/**
 * `옮기기`: opens what moves the plan of a notice. A plan of its own is held by the place screen, which opens on the day
 * the rain is expected (its hours with the rain on them) and carries the plan to the day that is put, leaving a trace
 * where it was. A day of a repeat cannot be held there (it has no id of its own): its page is where it is changed.
 */
export const useMoveNotice = (): ((notice: RainNotice) => void) => {
  const navigate = useNavigate();
  return (notice) =>
    void navigate(
      notice.plan.kind === "item"
        ? placeAddress([notice.plan.id], { from: notice.on, day: notice.on })
        : {
            to: "/day/$date/items/$id",
            params: { date: notice.plan.date, id: notice.plan.seriesId },
          },
    );
};
