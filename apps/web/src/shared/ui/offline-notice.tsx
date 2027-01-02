import { useCallback, useState } from "react";
import { Alert } from "./alert.tsx";
import { Fade } from "./motion/index.ts";

/**
 * The band that says why the buttons of a list are not pressed with no connection. It stands under all the page holds, so
 * a connection that goes or comes while the list is looked at moves no row (D40). The room it has taken is kept while the
 * screen is open: given back as the connection returns, it would bring a page scrolled to its foot down under the finger.
 */
export function OfflineNotice({
  shown,
  title,
}: {
  /** There is no connection, and the list is drawn. */
  readonly shown: boolean;
  readonly title: string;
}) {
  /* how tall the band stood */
  const [room, setRoom] = useState(0);
  const measure = useCallback((band: HTMLDivElement | null): void => {
    if (band !== null) setRoom(band.offsetHeight);
  }, []);
  return (
    <div className="-mt-4" style={{ minHeight: room }}>
      <Fade face={shown && "offline"} fit>
        <div ref={measure} className="pt-4">
          <Alert role="status" tone="info" title={title} />
        </div>
      </Fade>
    </div>
  );
}
