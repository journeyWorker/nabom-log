import { Component, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** Where a face stood on the screen, and how wide it was laid out. */
interface Place {
  readonly top: number;
  readonly width: number;
}

/** The places of the faces of the slot, and how tall the slot was, as the next draw was about to change them. */
interface Stood {
  readonly height: number;
  readonly places: ReadonlyMap<HTMLElement, Place>;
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
      places: new Map(
        facesIn(box).map((face) => {
          const { top, width } = face.getBoundingClientRect();
          return [face, { top, width }];
        }),
      ),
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
 * ones back there, as wide as they were: a day that does not scroll has no scroll bar, and a title laid out in the room it
 * leaves would break elsewhere and move the rows under it. While the day that comes is not placed yet (`waits`) the slot stays as tall as it was, or a day scrolled
 * to its end would be pulled down as its rows go.
 */
export function useStandingFace(waits: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const stood = useRef<Stood>(undefined);
  const leaving = useRef(new WeakMap<HTMLElement, Place>());
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.style.minHeight = waits ? `${stood.current?.height ?? 0}px` : "";
    for (const face of facesIn(element)) {
      if (!face.hasAttribute("data-fade-leaving")) {
        leaving.current.delete(face);
        face.style.top = "";
        face.style.width = "";
        continue;
      }
      const place = leaving.current.get(face) ?? stood.current?.places.get(face);
      if (place === undefined) continue;
      leaving.current.set(face, place);
      face.style.width = `${place.width}px`;
      face.style.top = `${place.top - element.getBoundingClientRect().top}px`;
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
