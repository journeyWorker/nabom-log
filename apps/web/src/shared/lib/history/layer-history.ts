import type {
  AnyRouter,
  HistoryLocation,
  ParsedLocation,
  RouterHistory,
} from "@tanstack/react-router";
import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { randomUuid } from "../../runtime/index.ts";

/**
 * What a layer over a screen (a sheet, a question, a screen-wide layer, the scene of a done day) is in the history: an
 * entry of its own, at the screen's address, so the browser's back, the phone's back and the edge swipe close it before
 * they leave the screen (Android closes an open dialog or bottom sheet first). It is the History API through the router's
 * own history: each entry keeps the router's index and key, which the way back, the scroll and the opener's focus read.
 *
 * An entry says which layers stand over the screen at it (`layers`, their ids from the lowest): one entry per open layer,
 * and as many entries as layers at every moment.
 *
 * - A layer that opens adds its entry (it is opened by a press, so Chrome keeps the entry for its back). One that is open
 *   in the app's first frame has its entry as soon as the rule is on, whichever of the two is drawn first.
 * - The browser's back passes the top entry: the layer whose entry is passed closes the way Esc closes it. A layer whose
 *   owner keeps it open (it does not take the close) is stepped forward to again: the back changed nothing.
 * - A layer closed by the app (its button, the scrim, Esc, a drag, a choice, a save) steps the history back over its
 *   entry. One that closes as another opens in the same turn hands its entry over, with no step: Chrome skips, on its back,
 *   the entries a page adds after a back or forward and before the next press. A layer that closes under one that stays
 *   open takes the open one's entry down with it: the open one keeps an entry, the closed one has none.
 * - Moves of the app while layers stand: leaving the screen (`back`, `go(-n)`) goes past the screen's layer entries in one
 *   move; a screen opened over its layers (another address, the layers open or closing with it) takes their entries, so
 *   the back from it is the screen without them; an address the screen replaces keeps its layers.
 * - An entry of a layer that is not open (a reload, the app drawn again, the forward to a closed layer) is stepped back
 *   over, to the screen with the layers that are open.
 * - A layer's entry is no place of its own: the screen's scroll is kept under one key on all of them (`scrollKeyOf`), and
 *   a step between them puts no scroll back (`steppedOverLayers`). The page stays where the person is looking, also when
 *   something opened above that place while the layer stood.
 *
 * Every write and step of the layers is made here, one at a time: a step is waited for (its `popstate`) before the next,
 * and a step that has no entry to land on (nothing before the first entry the history holds) is not taken.
 */

/** The key of the entry's state that names its layers. */
const KEY = "layers";
/** The key of a layer entry's state that holds its screen entry's key (`scrollKeyOf`). */
const SCREEN = "screen";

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
/**
 * The open layers, in the order they opened, and whether each has its entry. A layer is here from its first frame, the
 * rule on or not: the rule writes the entries of those it finds when it is put on.
 */
const open = new Map<string, { readonly close: () => void; entered: boolean }>();
/** The layers of the entry the history was last on, and that entry's index. */
let shown: ReadonlyArray<string> = [];
let shownAt = 0;
/** A step of ours is on its way: nothing else is written until it lands. */
let moving = false;
let timer: number | undefined;
/** Moves of the app that wait for the layers to settle. */
const held: Array<Move> = [];
/** A write of the layers through the router is going on: the history lets it through as it is. */
let writing = false;
/** The screen the history was last on (`screenOf`). */
let on = "";
/** The last move was a step between the entries of one screen: a layer closed, or the entry of one was stepped to. */
let overLayers = false;

const layersAt = ({ state }: HistoryLocation): ReadonlyArray<string> => {
  if (!(KEY in state)) return [];
  const value: unknown = state[KEY];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
};

/** `state` (a history state: an object the router wrote) naming `layers`, or none: it says nothing of its screen. */
const withLayers = <State extends object>(
  state: State & { readonly [KEY]?: unknown; readonly [SCREEN]?: unknown },
  layers: ReadonlyArray<string>,
) => {
  const { [KEY]: _gone, [SCREEN]: _screen, ...rest } = state;
  return layers.length === 0 ? rest : { ...rest, [KEY]: layers };
};

/** The key a screen's scroll is kept under: its entry's own, on that entry and on the entries of its layers. */
export const scrollKeyOf = ({ state, href }: HistoryLocation | ParsedLocation): string => {
  const screen: unknown = SCREEN in state ? state[SCREEN] : undefined;
  return typeof screen === "string" ? screen : (state.__TSR_key ?? href);
};

/**
 * Whether the history is where it is by a step between the entries of one screen's layers: a layer closed, or one that
 * is kept open was stepped to again. No screen was left, and none is to be put back where it stood.
 */
export const steppedOverLayers = (): boolean => overLayers;

/** Where the screen of an entry stands in the history: the entries of its layers over it are not counted. */
export const screenIndex = (location: HistoryLocation): number =>
  location.state.__TSR_index - layersAt(location).length;

/** Whether a screen stands before this one in the history, past the entries of this screen's layers. */
export function screenBefore(history: RouterHistory): boolean {
  return screenIndex(history.location) > 0;
}

/**
 * Which screen a location is on: the same on the screen's own entry and on the entries of its layers, another after any
 * move to a screen (on, back, or another address in this one's place).
 */
const screenOf = (location: HistoryLocation): string => `${screenIndex(location)} ${location.href}`;

/**
 * For what is done to a screen later than the press that asks for it: the way back once its page's exit has played, or
 * once its write has answered. Called at the press, it returns the question to ask then, once: whether the person has
 * stayed. They have not when the history has been on another screen since (the phone's back, a tab, another row), even
 * if they are at the same address again; going back then would take them from where they went. It is the history that is
 * watched and not the part that asked, which may be drawn anew while they stay (the screens when the day's first hour
 * changes).
 */
export function holdScreen(history: RouterHistory): () => boolean {
  const held = screenOf(history.location);
  let stayed = true;
  /* over at the first move, or when asked */
  const stop = history.subscribe(({ location }) => {
    if (screenOf(location) === held) return;
    stayed = false;
    stop();
  });
  return () => {
    stop();
    return stayed;
  };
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

/** What a step over the layers' own entries passes: no page's block asks about it. */
const OURS: Options = { ignoreBlocker: true };

/**
 * A step by `delta` entries: it lands with a `popstate`. A step back goes no further than the app's first entry
 * and the first one the history holds; one that has nowhere to go is not taken (the browser would do nothing and send no
 * `popstate`), and says so.
 */
const step = (delta: number, options: Options): boolean => {
  if (installed === undefined) return false;
  const { router, base } = installed;
  const reach = Math.min(router.history.location.state.__TSR_index, router.history.length - 1);
  const by = Math.max(delta, -reach);
  if (by === 0) return false;
  moving = true;
  base.go(by, options);
  return true;
};

/** An entry of the layers at the address the history is on, written through the router: its scroll stays where it is. */
const write = (layers: ReadonlyArray<string>, replace: boolean): void => {
  if (installed === undefined) return;
  const { router } = installed;
  const { location } = router.history;
  const state = withLayers(location.state, layers);
  const next = router.parseLocation({
    ...location,
    state: layers.length === 0 ? state : { ...state, [SCREEN]: scrollKeyOf(location) },
  });
  writing = true;
  try {
    void router.commitLocation({ ...next, replace, resetScroll: false, ignoreBlocker: true });
  } finally {
    writing = false;
  }
  /* each entry reaches the browser before the next is asked for: the history keeps only the last of a turn's writes */
  router.history.flush();
};

/** The path of an address the app moves to (`/day/2026-12-01?m=2026-12` is `/day/2026-12-01`). */
const pathOf = (href: string): string => new URL(href, window.location.href).pathname;

/** Brings the history to the open layers, or does the move of the app that waited. */
function settle(): void {
  timer = undefined;
  if (installed === undefined) return;
  const { router, base } = installed;
  while (!moving) {
    const { location } = router.history;
    const here = layersAt(location);
    /* the layers of this entry from the lowest that are still open: the rest have their entries stepped over */
    let kept = 0;
    while (kept < here.length && open.has(here[kept] ?? "")) kept += 1;
    const move = held.shift();
    if (move === undefined) {
      /* an open layer over one that closed is written again, over those still open below it: its entry goes with the
         closed one's, and the step over it is ours, not a back that closes it */
      for (const id of here.slice(kept)) {
        const layer = open.get(id);
        if (layer !== undefined) layer.entered = false;
      }
      const dropped = here.length - kept;
      const fresh = [...open].filter(([, layer]) => !layer.entered);
      if (dropped > 0) {
        /* a layer that opened as one closed takes its entry: no step back, then no write after a step */
        if (fresh.length > 0 && dropped === 1) {
          const layers = here.slice(0, kept);
          for (const [id, layer] of fresh) {
            layers.push(id);
            write(layers, layers.length === kept + 1);
            layer.entered = true;
          }
        } else if (!step(-(fresh.length === 0 ? dropped : dropped - 1), OURS))
          /* nothing before this entry to step to: it says the layers that are open */
          write(here.slice(0, kept), true);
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
    /* a move to another address is the screen's: the layers of this entry go with the screen it leaves */
    const stays =
      (move.kind === "push" || move.kind === "replace") && pathOf(move.path) !== location.pathname
        ? 0
        : kept;
    const dropped = here.length - stays;
    if (move.kind === "write") base.replace(move.path, move.state, move.options);
    else if (move.kind === "go") {
      if (move.delta > 0 || here.length === 0) base.go(move.delta, move.options);
      else {
        /* leaving the screen goes past its layers, as the move asked (a page's block asks about it) */
        step(move.delta - here.length, move.options);
      }
    } else if (move.kind === "push") {
      const state = withLayers(move.state ?? {}, []);
      if (dropped === 0) base.push(move.path, state, move.options);
      else if (dropped === 1) base.replace(move.path, state, move.options);
      else {
        held.unshift({ kind: "write", path: move.path, state, options: move.options });
        step(-(dropped - 1), OURS);
      }
    } else {
      const state = withLayers(move.state ?? {}, here.slice(0, stays));
      if (dropped === 0) base.replace(move.path, state, move.options);
      else {
        held.unshift({ kind: "write", path: move.path, state, options: move.options });
        step(-dropped, OURS);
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

/**
 * Puts the layers' rule on the router's history for as long as the app is drawn (from its first frame): the layers open
 * in that frame get their entries, and the entries of layers a reload left are stepped back over. Returns the way to take
 * it off: a router whose app is gone (a test that opens the app again, React's strict mode drawing the app twice) writes
 * and steps no more, whatever its layers did as they were taken away. The first settling waits for the frame to be
 * drawn, so an app drawn twice in it steps once.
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
    const beforeAt = shownAt;
    const screen = screenOf(location);
    const written = action.type === "PUSH" || action.type === "REPLACE";
    overLayers = !written && screen === on;
    on = screen;
    shown = layersAt(location);
    shownAt = location.state.__TSR_index;
    if (written) return;
    moving = false;
    /* the person went back past these layers' entries: they close as Esc closes them, the top one first, each drawn
       closed before the next is asked */
    const passed = before.filter((id) => !shown.includes(id) && open.get(id)?.entered === true);
    for (const id of passed.toReversed()) flushSync(() => open.get(id)?.close());
    /* a layer its owner keeps open did not close: its entry, just passed, is stepped forward to again */
    const top = passed.findLast((id) => open.has(id));
    if (top !== undefined)
      step(beforeAt - (before.length - 1 - before.indexOf(top)) - shownAt, OURS);
    schedule();
  });
  shown = layersAt(history.location);
  shownAt = history.location.state.__TSR_index;
  on = screenOf(history.location);
  /* only when there are layers to settle: until it has settled, every move of the app waits for it */
  if (shown.length > 0 || open.size > 0) schedule();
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
    shownAt = 0;
    on = "";
    overLayers = false;
  };
}

/**
 * The entry of a layer while it is `open`: the browser's back closes it with `close` (what Esc does), and once `close`
 * has run the layer is closed or it was kept open on purpose (its entry comes back). Not installed (a test of a part
 * alone), it writes nothing.
 */
export function useLayerEntry(open_: boolean, close: () => void): void {
  const latest = useRef(close);
  useLayoutEffect(() => {
    latest.current = close;
  });
  useLayoutEffect(() => {
    if (!open_) return undefined;
    const id = randomUuid().slice(0, 8);
    open.set(id, { close: () => latest.current(), entered: false });
    schedule();
    return () => {
      open.delete(id);
      schedule();
    };
  }, [open_]);
}
