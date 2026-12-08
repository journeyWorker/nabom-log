import { useState } from "react";
import { TabsSpecimen, type TabState } from "~/widgets/app-shell/index.ts";
import { Button, SectionTitle } from "~/shared/ui/index.ts";
import { Roll } from "~/shared/ui/motion/index.ts";
import { Specimen } from "./specimen.tsx";

/** The tabs with a lit tab that a press moves, so the pill can be seen gliding to it (D86). */
function LiveTabs({ side }: { readonly side: boolean }) {
  const [lit, setLit] = useState<TabState["lit"]>("day");
  const tabs: TabState = {
    lit,
    shown: true,
    gear: false,
    dialog: false,
    fills: false,
    press: (tab) => setLit(tab.id),
  };
  return <TabsSpecimen side={side} tabs={tabs} />;
}

/** One number of a line that a press changes, with the two presses that change it. */
function RollCell() {
  const [count, setCount] = useState(8);
  return (
    <div className="flex items-center gap-3">
      <p className="tabular text-label text-muted-foreground">
        <Roll value={count} /> items done
      </p>
      <Button
        variant="outline"
        size="touch"
        onClick={() => setCount((now) => Math.max(0, now - 1))}
      >
        −
      </Button>
      <Button variant="outline" size="touch" onClick={() => setCount((now) => now + 1)}>
        +
      </Button>
    </div>
  );
}

const KINDS = [
  {
    name: "to-do (mint)",
    face: "bg-kind-todo-soft",
    mark: "bg-kind-todo-mark",
    ink: "text-kind-todo-ink",
  },
  {
    name: "appointment (peach)",
    face: "bg-kind-appointment-soft",
    mark: "bg-kind-appointment-mark",
    ink: "text-kind-appointment-ink",
  },
  {
    name: "event (butter)",
    face: "bg-kind-anniversary-soft",
    mark: "bg-kind-anniversary-mark",
    ink: "text-kind-anniversary-ink",
  },
  {
    name: "important (sky)",
    face: "bg-kind-important-soft",
    mark: "bg-kind-important-mark",
    ink: "text-kind-important-ink",
  },
  {
    name: "fixed (lilac)",
    face: "bg-kind-fixed-soft",
    mark: "bg-kind-fixed-mark",
    ink: "text-kind-fixed-ink",
  },
] as const;

/**
 * What visual v4 adds (docs/design/visual-v4/01-tokens-delta.md): the tabs (the floating bar and the side navigation),
 * the tile and the line of what is chosen, and the three steps of the colour of a kind (the face, the mark, the ink).
 */
export function V4Sections() {
  return (
    <>
      <Specimen
        name="Tabs / bar (under the screen, below 840px)"
        note="A white pill with a shadow, 12px from the sides and the foot; the lit tab is the green face with its name in weight 800. In the dark theme the shadow is a light line on its upper edge."
        cells={{ default: <LiveTabs side={false} /> }}
      />
      <Specimen
        name="Tabs / side navigation (from 840px)"
        note="80px wide, the same five in the same order, 16px above the first, the settings gear at the foot."
        cells={{ default: <LiveTabs side /> }}
      />
      <Specimen
        name="Roll (a number that a press changes)"
        note="The new number comes up from below when it is more and down from above when it is less, a glyph's height, 200ms ease-out, and the old one leaves the other way. The line, and the words after it, stay. Reduced motion: it changes at once."
        cells={{ default: <RollCell /> }}
      />
      <Specimen
        name="Tile"
        note="A tile means nothing by its colour: `tile`, and `tile-pressed` while it is pressed. No line and no shadow."
        cells={{
          default: <div className="h-12 rounded-group bg-tile" />,
          pressed: <div className="h-12 rounded-group bg-tile-pressed" />,
        }}
      />
      <Specimen
        name="Selected outline"
        note="What is chosen (a date, a block, a tag, a segment, the line being written): 2px inside, in ink, on a `card` face."
        cells={{
          default: <div className="h-12 rounded-control bg-tile" />,
          selected: (
            <div className="h-12 rounded-control bg-card ring-2 ring-selected-outline ring-inset" />
          ),
        }}
      />
      <section aria-label="Kinds" className="flex flex-col gap-3 border-t border-border py-4">
        <div className="flex flex-col gap-1 px-margin">
          <SectionTitle>Kinds / soft, mark, ink</SectionTitle>
          <p className="text-caption text-muted-foreground">
            The face of a block or a row, the mark (a dot, a band, a bar) and the ink of a ring or a
            word on the face.
          </p>
        </div>
        <ul className="flex flex-col gap-1 px-margin">
          {KINDS.map((kind) => (
            <li
              key={kind.name}
              className={`flex items-center gap-3 rounded-chip px-3 py-2 ${kind.face}`}
            >
              <span className={`size-3 rounded-full ${kind.mark}`} />
              <span className="text-label text-foreground">{kind.name}</span>
              <span className={`ml-auto text-label font-bold ${kind.ink}`}>ink</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
