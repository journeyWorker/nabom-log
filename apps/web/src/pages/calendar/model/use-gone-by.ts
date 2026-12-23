import { useEffect, useRef, useState, type RefObject } from "react";

type Box = RefObject<HTMLDivElement | null>;

/** What of the day has gone by over the top of the scroll: the band (or its line), the date line, and anything at all. */
export function useGoneBy({
  box,
  dateLine,
  over,
  band,
  hours,
  fold,
}: {
  /** The box that scrolls. */
  readonly box: Box;
  readonly dateLine: Box;
  /** All of the head that scrolls, to its last line. */
  readonly over: Box;
  readonly band: Box;
  /** The day is shown as its hours. */
  readonly hours: boolean;
  readonly fold: number | undefined;
}) {
  const [passed, setPassed] = useState(false);
  const [datePassed, setDatePassed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headPassed = useRef(false);

  const look = (element: HTMLElement): void => {
    const top = element.getBoundingClientRect().top;
    const line = element.querySelector("[data-slot=band-line]");
    setPassed(
      hours &&
        (line !== null
          ? line.getBoundingClientRect().top < top
          : band.current !== null && band.current.getBoundingClientRect().bottom <= top),
    );
    setScrolled(element.scrollTop > (fold ?? 0));
    headPassed.current =
      over.current !== null && over.current.getBoundingClientRect().bottom <= top + 0.5;
  };
  const lookAtDate = (element: HTMLElement): void => {
    const line = dateLine.current?.getBoundingClientRect();
    setDatePassed(
      line !== undefined &&
        line.height > 0 &&
        line.bottom <= element.getBoundingClientRect().top + 0.5,
    );
  };
  /* the date line can go by with no scroll (what is over it folds away), so it is watched, not read from the scroll */
  useEffect(() => {
    const line = dateLine.current;
    if (line === null || box.current === null) return undefined;
    const watch = new IntersectionObserver(
      () => {
        if (box.current !== null && line.offsetHeight > 0) lookAtDate(box.current);
      },
      { root: box.current },
    );
    watch.observe(line);
    return () => watch.disconnect();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `lookAtDate` reads the refs alone
  }, [box, dateLine]);
  /** The day is at its head, whatever stood in the box before it. */
  const none = (): void => {
    setDatePassed(false);
    setScrolled(false);
    headPassed.current = false;
  };
  return { passed, datePassed, scrolled, headPassed, look, lookAtDate, none };
}
