import { createFileRoute, notFound } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

/**
 * The gallery of every part and state (`pages/gallery`) is the dev server's: like the mock server (`main.tsx`), the
 * import stands behind `import.meta.env.DEV`, which the build makes `false`, so the build drops the branch and
 * carries none of the gallery; there the address is a page that is not found.
 */
const Gallery = import.meta.env.DEV
  ? lazy(() =>
      import("~/pages/gallery/index.ts").then((module) => ({ default: module.GalleryPage })),
    )
  : undefined;

export const Route = createFileRoute("/dev/gallery")({
  beforeLoad: () => {
    if (Gallery === undefined) throw notFound();
  },
  component: () =>
    Gallery === undefined ? null : (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ),
});
