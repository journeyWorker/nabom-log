import { useState } from "react";
import { cn } from "~/shared/lib/classes/index.ts";
import {
  Button,
  Card,
  Folder,
  ImageViewer,
  MasonryGrid,
  MemoriesStack,
} from "~/shared/ui/index.ts";
import { Specimen, Wide } from "./specimen.tsx";

const noop = (): void => {};

/** A photo stand-in: a face of the theme, so the gallery reads nothing from the server. */
const FACES = [
  "bg-kind-todo-soft",
  "bg-kind-anniversary-soft",
  "bg-kind-important-soft",
  "bg-secondary",
];

function Picture({ at, className }: { readonly at: number; readonly className?: string }) {
  return (
    <span
      className={cn(
        "flex size-full items-center justify-center text-title font-bold text-foreground",
        FACES[at % FACES.length],
        className,
      )}
    >
      {at + 1}
    </span>
  );
}

const pictures = (count: number) =>
  Array.from({ length: count }, (_, at) => <Picture key={at} at={at} />);

const BRICKS = [
  { id: "a", photos: 3, lines: 1 },
  { id: "b", photos: 0, lines: 2 },
  { id: "c", photos: 1, lines: 0 },
  { id: "d", photos: 3, lines: 2 },
  { id: "e", photos: 0, lines: 1 },
];

function ViewerCell({ count }: { readonly count: number }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  return (
    <>
      <Button variant="outline" size="touch" onClick={() => setOpen(true)}>
        {count} photo{count === 1 ? "" : "s"}
      </Button>
      <ImageViewer
        open={open}
        count={count}
        index={index}
        onIndexChange={setIndex}
        onClose={() => setOpen(false)}
        labels={{
          viewer: "Photos",
          close: "Close",
          prev: "Previous",
          next: "Next",
          position: (n, total) => `${n} of ${total}`,
          thumb: (n) => `Photo ${n}`,
        }}
        actions={
          <Button variant="ghost" size="touch" className="text-label" onClick={noop}>
            Take off
          </Button>
        }
        renderImage={(at) => (
          <Picture at={at} className="aspect-[4/5] max-h-full w-auto rounded-chip" />
        )}
        renderThumb={(at) => <Picture at={at} className="rounded-chip" />}
      />
    </>
  );
}

/** Stage 3 of the Avara redesign: the album's pile, wall, folder and viewer. */
export function PhotoSections() {
  return (
    <>
      <Specimen
        name="MemoriesStack (Avara memories-card, motion)"
        note="The front photo straight, the next two tilted behind (D93); a pointer spreads them. One photo is one card. Without a press it is a picture."
        cells={{
          default: <MemoriesStack label="1 photo" pictures={pictures(1)} onOpen={noop} />,
          pressed: <MemoriesStack label="5 photos" pictures={pictures(3)} more={2} onOpen={noop} />,
          disabled: <MemoriesStack label="3 photos, still" pictures={pictures(3)} />,
        }}
      />
      <Wide
        name="MasonryGrid (Avara masonry-grid, motion)"
        note="Bricks of other heights fit together; the order runs along the rows (a, b, then c under a)."
        cells={{
          default: (
            <div className="px-margin">
              <MasonryGrid items={BRICKS} keyOf={(brick) => brick.id}>
                {(brick) => (
                  <Card variant="flat" className="gap-1 p-2">
                    {brick.photos > 0 && (
                      <MemoriesStack
                        label={`${brick.id} photos`}
                        pictures={pictures(brick.photos)}
                        onOpen={noop}
                        className="px-3 pt-3"
                      />
                    )}
                    <span className="p-2 text-label font-bold text-muted-foreground">
                      {brick.id}
                    </span>
                    {Array.from({ length: brick.lines }, (_, line) => (
                      <span key={line} className="px-2 text-body">
                        A line of the diary
                      </span>
                    ))}
                  </Card>
                )}
              </MasonryGrid>
            </div>
          ),
        }}
      />
      <Specimen
        name="Folder (Avara folder, motion)"
        note="The month's photos peek out; a pointer, the focus or a press tips the pocket open."
        cells={{
          default: (
            <Folder label="The month's page" count="12 photos" papers={pictures(3)} onOpen={noop} />
          ),
          disabled: <Folder label="The month's page" papers={[]} onOpen={noop} />,
        }}
      />
      <Specimen
        name="ImageViewer (Avara image-viewer, slider + thumbnails)"
        note="Slide, ‹ ›, or the arrow keys; dots on a phone, the strip from 640px. One photo has no way to another."
        cells={{
          default: <ViewerCell count={3} />,
          disabled: <ViewerCell count={1} />,
        }}
      />
    </>
  );
}
