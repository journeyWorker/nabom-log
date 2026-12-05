import { useState, type ComponentProps } from "react";
import { cx } from "../../lib/classes/index.ts";

/** Keep the image's own geometry while its pixels load. */
export function ImageFade({ className, src, onLoad, onError, ...props }: ComponentProps<"img">) {
  const [drawn, setDrawn] = useState<string>();
  return (
    <img
      {...props}
      src={src}
      className={cx(className, "photo-decode", drawn === src ? "opacity-100" : "opacity-0")}
      onLoad={(event) => {
        const image = event.currentTarget;
        const current = image.currentSrc;
        void image.decode().then(
          () => {
            if (image.currentSrc === current) setDrawn(src);
          },
          () => {
            if (image.currentSrc === current && image.complete) setDrawn(src);
          },
        );
        onLoad?.(event);
      }}
      onError={(event) => {
        setDrawn(src);
        onError?.(event);
      }}
    />
  );
}
