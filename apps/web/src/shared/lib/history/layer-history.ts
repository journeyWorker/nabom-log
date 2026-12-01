import type { AnyRouter, HistoryLocation, RouterHistory } from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";

/**
 * What a layer over a screen (a sheet, a question, a screen-wide layer, the scene of a done day) is in the history: an
 * entry of its own, at the screen's address, so the browser's back, the phone's back and the edge swipe close it before
 * they leave the screen (Android closes an open dialog or bottom sheet first). It is the History API through the router's
 * own history: each entry keeps the router's index and key, which the way back, the scroll and the opener's focus read.
 *
 * An entry says which layers stand over the screen at it (`layers`, their ids from the lowest): one entry per open layer,
 * and as many entries as layers at every moment.
 *
 * - A layer that opens adds its entry (it is opened by a press, so Chrome keeps the entry for its back).
 * - The browser's back passes the top entry: the layer whose entry is passed closes the way Esc closes it.
 * - A layer closed by the app (its button, the scrim, Esc, a drag, a choice, a save) steps the history back over its
 *   entry. One that closes as another opens in the same turn hands its entry over, with no step: Chrome skips, on its back,
 *   the entries a page adds after a back or forward and before the next press.
 * - Moves of the app while layers stand: leaving the screen (`back`, `go(-n)`) goes past the screen's layer entries in one
 *   move; a screen opened from a layer that closes with it takes the layer's entry (a replace), so the back from it is the
 *   screen without the layer; an address the screen replaces keeps its layers.
 * - An entry of a layer that is not open (a reload, the app opened again, the forward to a closed layer) is stepped back
 *   over at once, to the screen with the layers that are open.
 *
 * Every write and step of the layers is made here, one at a time: a step is waited for (its `popstate`) before the next.
 */

/** The key of the entry's state that names its layers. */
const KEY = "layers";

type Options = Parameters<RouterHistory["go"]>[1];

type Move =
  | {
      readonly kind: "push" | "replace";
      readonly path: string;
      readonly state: object | undefined;
      readonly options: Options;
    }
  | { readonly kind: "go"; readonly delta: number; readonly options: Options }
  /* the top entry is replaced as it is given: a move of the app after the entries of closed layers were stepped over */
  | {
      readonly kind: "write";
      readonly path: string;
      readonly state: object;
      readonly options: Options;
    };

interface Base {
  readonly push: RouterHistory["push"];
  readonly replace: RouterHistory["replace"];
  readonly go: RouterHistory["go"];
}

let installed: { readonly router: AnyRouter; readonly base: Base } | undefined;
/** The open layers, in the order they opened, and whether each has its entry. */
const open = new Map<string, { readonly close: () => void; entered: boolean }>();
/** The layers of the entry the history was last on. */
let shown: ReadonlyArray<string> = [];
/** A step of ours is on its way: nothing else is written until it lands. */
let moving = false;
let timer: number | undefined;
/** Moves of the app that wait for the layers to settle. */
const held: Array<Move> = [];
/** A write of the layers through the router is going on: the history lets it through as it is. */
let writing = false;

const layersAt = ({ state }: HistoryLocation): ReadonlyArray<string> => {
  if (!(KEY in state)) return [];
  const value: unknown = state[KEY];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
};

/** `state` (a history state: an object the router wrote) naming `layers`, or none. */
const withLayers = <State extends object>(state: State, layers: ReadonlyArray<string>): State => {
  const { [KEY]: _gone, ...rest } = state as State & { readonly [KEY]?: unknown };
  return (layers.length === 0 ? rest : { ...rest, [KEY]: layers }) as State;
};

/** Whether a screen stands before this one in the history, past the entries of this screen's layers. */
export function screenBefore(history: RouterHistory): boolean {
  const { location } = history;
  return location.state.__TSR_index - layersAt(location).length > 0;
}

/**
 * Whether `location` is the entry of a layer. A move the app asked for there is the screen's: a screen opened from a layer
 * that closes with it comes as a replace of the layer's entry, and is a push of the screen all the same.
 */
export function onLayerEntry(location: HistoryLocation): boolean {
  return layersAt(location).length > 0;
}

const schedule = (): void => {
  if (installed !== undefined && timer === undefined) timer = window.setTimeout(settle, 0);
};

/** A step of ours over entries we wrote: it lands with a `popstate`. */
const step = (delta: number): void => {
  if (installed === undefined || delta === 0) return;
  moving = true;
  installed.base.go(delta, { ignoreBlocker: true });
};

/** An entry of the layers at the address the history is on, written through the router: its scroll stays where it is. */
const write = (layers: ReadonlyArray<string>, replace: boolean): void => {
  if (installed === undefined) return;
  const { router } = installed;
  const { location } = router.history;
  const next = router.parseLocation({ ...location, state: withLayers(location.state, layers) });
  writing = true;
  try {
    void router.commitLocation({ ...next, replace, resetScroll: false, ignoreBlocker: true });
  } finally {
    writing = false;
  }
  /* each entry reaches the browser before the next is asked for: the history keeps only the last of a turn's writes */
  router.history.flush();
};

/** Brings the history to the open layers, or does the move of the app that waited. */
function settle(): void {
  timer = undefined;
  if (installed === undefined) return;
  const { router, base } = installed;
  while (!moving) {
    const here = layersAt(router.history.location);
    let kept = 0;
    while (kept < here.length && open.has(here[kept] ?? "")) kept += 1;
    const dropped = here.length - kept;
    const move = held.shift();
    if (move === undefined) {
      const fresh = [...open].filter(([, layer]) => !layer.entered);
      if (dropped > 0) {
        /* a layer that opened as one closed takes its entry: no step back, then no write after a step */
        if (fresh.length === 0) step(-dropped);
        else if (dropped > 1) step(-(dropped - 1));
        else {
          const layers = here.slice(0, kept);
          for (const [id, layer] of fresh) {
            layers.push(id);
            write(layers, layers.length === kept + 1);
            layer.entered = true;
          }
        }
        continue;
      }
      const layers = [...here];
      for (const [id, layer] of fresh) {
        layers.push(id);
        write(layers, false);
        layer.entered = true;
      }
      return;
    }
    if (move.kind === "write") base.replace(move.path, move.state, move.options);
    else if (move.kind === "go") {
      if (move.delta > 0 || here.length === 0) base.go(move.delta, move.options);
      else {
        /* leaving the screen goes past its layers; never past the first entry of the app */
        const index = router.history.location.state.__TSR_index;
        moving = true;
        base.go(Math.max(move.delta - here.length, -index), move.options);
      }
    } else if (move.kind === "push") {
      const state = withLayers(move.state ?? {}, []);
      if (dropped === 0) base.push(move.path, state, move.options);
      else if (dropped === 1) base.replace(move.path, state, move.options);
      else {
        held.unshift({ kind: "write", path: move.path, state, options: move.options });
        step(-(dropped - 1));
      }
    } else {
      const state = withLayers(move.state ?? {}, here.slice(0, kept));
      if (dropped === 0) base.replace(move.path, state, move.options);
      else {
        held.unshift({ kind: "write", path: move.path, state, options: move.options });
        step(-dropped);
      }
    }
    /* what the move opened (a question its block put) is drawn before the layers are settled: it takes a closed
       layer's entry rather than writing one after a step */
    if (!moving) {
      schedule();
      return;
    }
  }
}

/** A move of the app: done now when no layer stands, otherwise once the layers have settled. */
const request = (move: Move): void => {
  if (installed === undefined) return;
  const { router, base } = installed;
  if (
    writing ||
    (!moving &&
      timer === undefined &&
      held.length === 0 &&
      layersAt(router.history.location).length === 0)
  ) {
    if (move.kind === "go") base.go(move.delta, move.options);
    else if (move.kind === "push") base.push(move.path, move.state, move.options);
    else base.replace(move.path, move.state, move.options);
    return;
  }
  held.push(move);
  schedule();
};

/** The histories whose leftover layer entries were already stepped back over as the page opened. */
const rewound = new WeakSet<RouterHistory>();

/**
 * Puts the layers' rule on the router's history for as long as the app is drawn (from its first frame): the entries of
 * layers a reload left are stepped back over at once. Returns the way to take it off: a router whose app is gone (a test
 * that opens the app again) writes and steps no more, whatever its layers did as they were taken away.
 */
export function installLayerHistory(router: AnyRouter): () => void {
  const history: RouterHistory = router.history;
  const own = { push: history.push, replace: history.replace, go: history.go, back: history.back };
  installed = { router, base: own };
  history.push = (path, state, options) => request({ kind: "push", path, state, options });
  history.replace = (path, state, options) => request({ kind: "replace", path, state, options });
  history.go = (delta, options) => request({ kind: "go", delta, options });
  history.back = (options) => request({ kind: "go", delta: -1, options });
  const unsubscribe = history.subscribe(({ location, action }) => {
    const before = shown;
    shown = layersAt(location);
    if (action.type === "PUSH" || action.type === "REPLACE") return;
    moving = false;
    /* the person went back past these layers' entries: they close as Esc closes them, the top one first */
    for (const id of before.toReversed())
      if (!shown.includes(id)) {
        const layer = open.get(id);
        if (layer !== undefined) {
          open.delete(id);
          layer.close();
        }
      }
    schedule();
  });
  shown = layersAt(history.location);
  /* once per page: the app drawn again over the same history (React's strict mode) waits for the step already taken */
  if (shown.length > 0 && rewound.has(history)) moving = true;
  else {
    rewound.add(history);
    step(-shown.length);
  }
  return () => {
    unsubscribe();
    Object.assign(history, own);
    window.clearTimeout(timer);
    installed = undefined;
    timer = undefined;
    moving = false;
    held.length = 0;
    open.clear();
    shown = [];
  };
}

/**
 * The entry of a layer while it is `open`: the browser's back closes it with `close` (what Esc does). Not installed (a
 * test of a part alone), it does nothing.
 */
export function useLayerEntry(open_: boolean, close: () => void): void {
  const latest = useRef(close);
  useLayoutEffect(() => {
    latest.current = close;
  });
  useLayoutEffect(() => {
    if (!open_ || installed === undefined) return undefined;
    const id = crypto.randomUUID().slice(0, 8);
    open.set(id, { close: () => latest.current(), entered: false });
    schedule();
    return () => {
      open.delete(id);
      schedule();
    };
  }, [open_]);
}
