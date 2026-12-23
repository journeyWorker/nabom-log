import { useState } from "react";
import { lastPersonMove, takePersonMove } from "~/shared/ui/motion/index.ts";

/**
 * Counts the changes of which tiles the diary has that the person made (a pick, `지우기`, `떼기`, `되돌리기`): the tiles and
 * what stands under them slide to their new places only when it goes up (D40). A change that a read or another window
 * brought is drawn at once, and a photo that has gone up is the same tile.
 */
export function useTileTurn(ids: ReadonlyArray<string>): number {
  const tiles = ids.toSorted().join(" ");
  const [seen, setSeen] = useState(() => ({ tiles, turn: 0, used: lastPersonMove() }));
  if (seen.tiles !== tiles) {
    const took = takePersonMove(seen.used);
    setSeen({ tiles, turn: took.moves ? seen.turn + 1 : seen.turn, used: took.used });
  }
  return seen.turn;
}
