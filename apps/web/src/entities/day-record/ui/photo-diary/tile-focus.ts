/**
 * The focus of a day's photos, the diary's grid and the day's row alike, when what had it goes away: the control of the
 * status cell or of the sheet, a photo that is erased or taken off, one that comes back by `되돌리기`. A tile is told by
 * its photo's id, which its place has too; a photo another was chosen for is replaced by one with another id and the
 * same order. It moves without scrolling, and not at all after the person's next press or key.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

interface Tile {
  readonly id: string;
  readonly order: number;
}

type Held =
  /** The focus stays with this tile, whatever is drawn in it. */
  | { readonly stays: Tile }
  /** The focus goes to this tile once it is there. */
  | { readonly comes: Tile }
  /** This tile is being erased: once it has gone, the focus goes to what stood beside it. */
  | { readonly erased: string; readonly beside: ReadonlyArray<Element> };

/* a tile that is fading out is not one any more: it takes no press and no focus (`MotionRow` makes it `inert`) */
const tileOf = (list: Element, id: string): Element | null =>
  list.querySelector(`:scope > [data-tile="${id}"]:not([inert])`);

const found = (list: Element, { id, order }: Tile): Element | null =>
  tileOf(list, id) ?? list.querySelector(`:scope > [data-order="${order}"]:not([inert])`);

/** The first tile from `tile` on, one way, that is not fading out. */
const standing = (
  tile: Element | null,
  way: "nextElementSibling" | "previousElementSibling",
): Element | null => (tile?.hasAttribute("inert") === true ? standing(tile[way], way) : tile);

/** The tile's button; its list item while it has none that takes a press (a turning place, a waiting `사진 추가`). */
const give = (tile: Element | null): void =>
  (tile?.querySelector<HTMLElement>("button:enabled") ?? (tile as HTMLElement | null))?.focus({
    preventScroll: true,
  });

/**
 * `list`: the tiles, each a child with `data-tile`, `data-order` and `tabIndex={-1}`. `add`: `사진 추가`, when it stands
 * outside the list: the focus goes there when no photo is beside an erased one, or when there is no list at all.
 */
export function useTileFocus(
  list: RefObject<HTMLElement | null>,
  add?: () => HTMLElement | null | undefined,
) {
  const held = useRef<Held>(undefined);
  /* the erase the focus has followed: a layer that closes after may take the focus away again (`stay`) */
  const followed = useRef<Extract<Held, { readonly erased: string }>>(undefined);
  useEffect(() => {
    const letGo = (): void => {
      held.current = undefined;
      followed.current = undefined;
    };
    document.addEventListener("pointerdown", letGo, true);
    document.addEventListener("keydown", letGo, true);
    return () => {
      document.removeEventListener("pointerdown", letGo, true);
      document.removeEventListener("keydown", letGo, true);
    };
  }, []);
  /* once the erased tile has gone. A layer that still stands over the screen keeps the focus in itself, so the tile
   * stays held until the focus is where it goes: the sheet asks again when it has gone (`stay`). */
  const settle = (tiles: Element, at: Extract<Held, { readonly erased: string }>): void => {
    if (tileOf(tiles, at.erased) !== null) return;
    const next = at.beside.find((each) => each.isConnected && !each.hasAttribute("inert"));
    if (next !== undefined) give(next);
    else add?.()?.focus({ preventScroll: true });
    const active = document.activeElement;
    if (next !== undefined ? !next.contains(active) : active !== add?.()) return;
    held.current = undefined;
    followed.current = at;
  };
  useLayoutEffect(() => {
    const at = held.current;
    const tiles = list.current;
    if (at === undefined || tiles === null) return;
    if ("erased" in at) settle(tiles, at);
    else if ("comes" in at) {
      const tile = found(tiles, at.comes);
      if (tile === null) return;
      held.current = undefined;
      give(tile);
    } else {
      const active = document.activeElement;
      // a tile that is fading out still has the focus until the browser's next frame takes it away
      const fading = tiles.contains(active) && active?.closest("li[inert]") !== null;
      // what had the focus was drawn away: the same tile, or the one that took its place
      if (active === document.body || fading) give(found(tiles, at.stays));
    }
  });
  return {
    /** Gives the focus to this tile and keeps it there. */
    stay: (tile: Tile): void => {
      // erased meanwhile: it has its own place to go to
      const at = held.current ?? followed.current;
      if (at !== undefined && "erased" in at && at.erased === tile.id) {
        if (list.current !== null) settle(list.current, at);
        return;
      }
      held.current = { stays: tile };
      if (list.current === null) add?.()?.focus({ preventScroll: true });
      else give(tileOf(list.current, tile.id));
    },
    /** `되돌리기`: the focus goes to the photo that comes back. */
    comeBack: (tile: Tile): void => {
      const there = list.current === null ? null : found(list.current, tile);
      held.current = there === null ? { comes: tile } : undefined;
      give(there);
    },
    /** Call before the tile is erased or taken off: the photo after it gets the focus, else the one before. */
    leave: (id: string): void => {
      /* with no list there is nothing beside it: `stay` then finds `사진 추가` */
      if (list.current === null) return;
      const tile = tileOf(list.current, id);
      const beside = (["nextElementSibling", "previousElementSibling"] as const).map((way) =>
        standing(tile?.[way] ?? null, way),
      );
      held.current = { erased: id, beside: beside.filter((each) => each !== null) };
    },
  };
}
