/**
 * The focus of the diary's grid after a failed tile's strip: the control that had it goes away with the strip, or the
 * tile it was given to changes under it. A tile is told by its photo's id, which its place has too; a place filled by a
 * new choice is replaced by one with another id and the same order. It moves without scrolling, and not at all after the
 * person's next press or key.
 */
import { useEffect, useLayoutEffect, useRef } from "react";

type Held =
  /** The focus stays with this tile, whatever is drawn in it. */
  | { readonly id: string; readonly order: number }
  /** This tile is being erased: once it has gone, the focus goes to what stood after it. */
  | { readonly erased: string; readonly next: Element | null };

/* a tile that is fading out is not one any more: it takes no press and no focus (`MotionRow` makes it `inert`) */
const tileOf = (list: Element, id: string): Element | null =>
  list.querySelector(`:scope > [data-tile="${id}"]:not([inert])`);

/** The first tile from `tile` on that is not fading out. */
const standing = (tile: Element | null): Element | null =>
  tile?.hasAttribute("inert") === true ? standing(tile.nextElementSibling) : tile;

/** The tile's button; its list item while it has none that takes a press (a turning place, a waiting `사진 추가`). */
const give = (tile: Element | null): void =>
  (tile?.querySelector<HTMLElement>("button:enabled") ?? (tile as HTMLElement | null))?.focus({
    preventScroll: true,
  });

export function useTileFocus() {
  const list = useRef<HTMLUListElement>(null);
  const held = useRef<Held>(undefined);
  useEffect(() => {
    const letGo = (): void => {
      held.current = undefined;
    };
    document.addEventListener("pointerdown", letGo, true);
    document.addEventListener("keydown", letGo, true);
    return () => {
      document.removeEventListener("pointerdown", letGo, true);
      document.removeEventListener("keydown", letGo, true);
    };
  }, []);
  useLayoutEffect(() => {
    const at = held.current;
    const grid = list.current;
    if (at === undefined || grid === null) return;
    if ("erased" in at) {
      if (tileOf(grid, at.erased) !== null) return;
      held.current = undefined;
      const next = at.next?.isConnected === true ? standing(at.next) : null;
      give(next ?? grid.lastElementChild);
    } else {
      const active = document.activeElement;
      // a tile that is fading out still has the focus until the browser's next frame takes it away
      const fading = grid.contains(active) && active?.closest("li[inert]") !== null;
      // what had the focus was drawn away: the same tile, or the one that took its place
      if (active === document.body || fading)
        give(
          tileOf(grid, at.id) ??
            grid.querySelector(`:scope > [data-order="${at.order}"]:not([inert])`),
        );
    }
  });
  return {
    list,
    /** Gives the focus to this tile and keeps it there. */
    stay: ({ id, order }: { readonly id: string; readonly order: number }): void => {
      held.current = { id, order };
      if (list.current !== null) give(tileOf(list.current, id));
    },
    /** Call before the tile is erased. */
    leave: (id: string): void => {
      const tile = list.current === null ? null : tileOf(list.current, id);
      held.current = { erased: id, next: standing(tile?.nextElementSibling ?? null) };
    },
  };
}
