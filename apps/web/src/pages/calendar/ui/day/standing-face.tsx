import { Component, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** Where the faces of the slot stood on the screen, and how tall the slot was, as the next draw was about to change them. */
interface Stood {
  readonly height: number;
  readonly tops: ReadonlyMap<HTMLElement, number>;
}

/** The faces in the slot of the `Fade` that `box` holds: the one that is there and the ones that leave. */
const facesIn = (box: HTMLElement | null): ReadonlyArray<HTMLElement> =>
  [...(box?.firstElementChild?.children ?? [])].filter((face) => face instanceof HTMLElement);

interface SlotProps {
  readonly box: RefObject<HTMLDivElement | null>;
  readonly onDraw: (stood: Stood) => void;
  readonly children: ReactNode;
}

/** The one place React tells where things stood before a draw changes them (`getSnapshotBeforeUpdate`) is a class. */
class Slot extends Component<SlotProps> {
  override getSnapshotBeforeUpdate(): Stood {
    const box = this.props.box.current;
    return {
      height: box?.offsetHeight ?? 0,
      tops: new Map(facesIn(box).map((face) => [face, face.getBoundingClientRect().top])),
    };
  }
  override componentDidUpdate(_props: SlotProps, _state: unknown, stood: Stood): void {
    this.props.onDraw(stood);
  }
  override render(): ReactNode {
    return <div ref={this.props.box}>{this.props.children}</div>;
  }
}

/**
 * The face of a day that leaves fades out where the person saw it. It is laid over the slot while it goes, and the slot
 * moves under it: another day has another head over its rows and is scrolled to its own place. So each draw reads where the
 * faces stood and, once the day's scroll is put (call this after `useDayScroll`: its effects come first), puts the leaving
 * ones back there. While the day that comes is not placed yet (`waits`) the slot stays as tall as it was, or a day scrolled
 * to its end would be pulled down as its rows go.
 */
export function useStandingFace(waits: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const stood = useRef<Stood>(undefined);
  const leaving = useRef(new WeakMap<HTMLElement, number>());
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.style.minHeight = waits ? `${stood.current?.height ?? 0}px` : "";
    for (const face of facesIn(element)) {
      if (!face.hasAttribute("data-fade-leaving")) {
        leaving.current.delete(face);
        face.style.top = "";
        continue;
      }
      const top = leaving.current.get(face) ?? stood.current?.tops.get(face);
      if (top === undefined) continue;
      leaving.current.set(face, top);
      face.style.top = `${top - element.getBoundingClientRect().top}px`;
    }
  });
  return {
    box,
    onDraw: (next: Stood): void => {
      stood.current = next;
    },
  };
}

export { Slot as StandingFace };
