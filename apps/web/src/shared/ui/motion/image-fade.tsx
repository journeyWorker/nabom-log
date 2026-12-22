import { useEffect, useState, type ComponentProps } from "react";
import { cx } from "../../lib/classes/index.ts";

/**
 * Keep the image's geometry while its pixels load. An image that has drawn a picture goes on showing it when `src`
 * changes, until the next one has been decoded off the page (an `img` whose address changes paints nothing while the new
 * one loads): give a different thing an element of its own (`key`). On failure it stays invisible; the caller owns the
 * error state.
 */
export function ImageFade({ className, src, onLoad, onError, ...props }: ComponentProps<"img">) {
  const [drawn, setDrawn] = useState<string>();
  const showing = drawn ?? src;
  useEffect(() => {
    if (drawn === undefined || src === undefined || src === drawn) return undefined;
    let stale = false;
    const next = new Image();
    next.src = src;
    // failure-policy: a next picture that cannot be opened is handed over too, and the element says so through `onError`
    void next
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (!stale) setDrawn(src);
      });
    return () => {
      stale = true;
    };
  }, [drawn, src]);
  return (
    <img
      {...props}
      src={showing}
      className={cx(className, "photo-decode", drawn === undefined ? "opacity-0" : "opacity-100")}
      onLoad={(event) => {
        const image = event.currentTarget;
        void image
          .decode()
          .then(
            () => true,
            () => image.naturalWidth > 0,
          )
          .then((decoded) => {
            if (decoded && image.getAttribute("src") === showing) setDrawn(showing);
          });
        onLoad?.(event);
      }}
      onError={(event) => {
        setDrawn(undefined);
        onError?.(event);
      }}
    />
  );
}
