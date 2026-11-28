/** What is open in the column at the right of the 할 일 tab (it is the whole screen under 600px). */
export type Pane =
  | { readonly kind: "todo"; readonly id: string }
  | { readonly kind: "routine"; readonly id: string }
  | { readonly kind: "routine-new" };

/** The pane an address opens: `/someday/$id`, `/someday/routines/$id` and `/someday/routines/new`; the list's own address opens none. */
export const paneOf = (pathname: string): Pane | undefined => {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (path === "/someday/routines/new") return { kind: "routine-new" };
  const routine = /^\/someday\/routines\/([^/]+)$/.exec(path)?.[1];
  if (routine !== undefined) return { kind: "routine", id: decodeURIComponent(routine) };
  const todo = /^\/someday\/([^/]+)$/.exec(path)?.[1];
  return todo === undefined ? undefined : { kind: "todo", id: decodeURIComponent(todo) };
};
