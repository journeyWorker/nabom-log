import type { Category } from "~/shared/api/index.ts";

/** The pale face of a kind with its ink: a chip or a block that says the kind by its colour (D71). Written whole so the classes are found. */
export const KIND_CHIP: Record<Category, string> = {
  todo: "bg-kind-todo-soft text-kind-todo-ink",
  appointment: "bg-kind-appointment-soft text-kind-appointment-ink",
  anniversary: "bg-kind-anniversary-soft text-kind-anniversary-ink",
  important: "bg-kind-important-soft text-kind-important-ink",
  fixed: "bg-kind-fixed-soft text-kind-fixed-ink",
};

/** The ink of a kind alone, for a face that is not its pale one (a block that is done stands back on a paler face). */
export const KIND_INK: Record<Category, string> = {
  todo: "text-kind-todo-ink",
  appointment: "text-kind-appointment-ink",
  anniversary: "text-kind-anniversary-ink",
  important: "text-kind-important-ink",
  fixed: "text-kind-fixed-ink",
};
