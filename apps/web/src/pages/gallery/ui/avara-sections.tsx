import { useState } from "react";
import {
  Button,
  Checkbox,
  Choice,
  ChoiceGroup,
  ConfirmDialog,
  FullLayer,
  IconButton,
  Item,
  Switch,
  TimePicker,
  ToggleGroup,
  ToggleGroupItem,
} from "~/shared/ui/index.ts";
import { Specimen } from "./specimen.tsx";

const noop = (): void => {};

const COLORS = ["green", "acorn", "honey"] as const;

function ToggleCell({ multiple }: { readonly multiple: boolean }) {
  const [one, setOne] = useState<string>("green");
  const [many, setMany] = useState<Array<string>>(["green", "honey"]);
  const items = COLORS.map((color) => (
    <ToggleGroupItem
      key={color}
      value={color}
      className="border border-input bg-card px-4 hover:bg-accent data-[state=on]:selected-mark data-[state=on]:font-bold"
    >
      {color}
    </ToggleGroupItem>
  ));
  return multiple ? (
    <ToggleGroup
      type="multiple"
      aria-label="colours"
      value={many}
      onValueChange={setMany}
      className="flex-wrap"
    >
      {items}
    </ToggleGroup>
  ) : (
    <ToggleGroup
      type="single"
      aria-label="colour"
      value={one}
      onValueChange={setOne}
      className="flex-wrap"
    >
      {items}
    </ToggleGroup>
  );
}

function ChoiceCell() {
  const [value, setValue] = useState("b");
  return (
    <ChoiceGroup aria-label="faces" value={value} onValueChange={setValue} className="flex gap-2">
      {["a", "b", "c"].map((each) => (
        <Choice
          key={each}
          value={each}
          aria-label={each}
          className="flex size-target items-center justify-center rounded-full bg-tile data-[state=checked]:selected-mark"
        >
          {each}
        </Choice>
      ))}
    </ChoiceGroup>
  );
}

function SwitchCell({ disabled = false }: { readonly disabled?: boolean }) {
  const [on, setOn] = useState(true);
  return (
    <div className="flex items-center gap-3">
      <Switch
        id={`switch-${String(disabled)}`}
        checked={on}
        onCheckedChange={setOn}
        disabled={disabled}
      />
      <Checkbox
        checked={on}
        onCheckedChange={(next) => setOn(next === true)}
        disabled={disabled}
        aria-label="check"
      />
    </div>
  );
}

function TimeCell() {
  const [time, setTime] = useState("21:30");
  return (
    <div className="flex flex-col gap-2">
      <TimePicker value={time} onChange={setTime} />
      <p className="tabular text-caption text-muted-foreground">{time}</p>
    </div>
  );
}

/** Two ways to answer and one way out (the acts stacked, each with its line), against one act beside the way out. */
function DialogCell({ two }: { readonly two: boolean }) {
  const [open, setOpen] = useState(false);
  const close = (): void => setOpen(false);
  return (
    <>
      <Button variant="outline" size="touch" onClick={() => setOpen(true)}>
        {two ? "Two acts" : "One act"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={two ? "Delete the plan?" : "Sign out?"}
        detail="What is lost, in one sentence."
        actions={
          two
            ? [
                { label: "This day only", detail: "The other days stay.", onClick: close },
                { label: "All of them", detail: "Every day of it goes.", onClick: close },
              ]
            : [{ label: "Sign out", onClick: close }]
        }
        cancelLabel="Cancel"
      />
    </>
  );
}

function LayerCell() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="touch" onClick={() => setOpen(true)}>
        FullLayer
      </Button>
      <FullLayer
        open={open}
        onOpenChange={setOpen}
        above
        aria-label="A layer"
        className="h-dvh w-full bg-background"
      >
        <div className="mx-auto flex max-w-md items-center justify-between p-page">
          <IconButton label="close" variant="ghost" onClick={() => setOpen(false)}>
            ×
          </IconButton>
          <p className="text-label text-muted-foreground">Esc, or the way back, closes it.</p>
        </div>
      </FullLayer>
    </>
  );
}

/** The parts the Avara and Radix step put in place of Base UI (avara-redesign stage 1). */
export function AvaraSections() {
  return (
    <>
      <Specimen
        name="ToggleGroup (Radix, single and multiple)"
        note="A second press on the chosen one of a single group keeps it. Arrow keys move along the row."
        cells={{
          default: <ToggleCell multiple={false} />,
          selected: <ToggleCell multiple />,
        }}
      />
      <Specimen
        name="ChoiceGroup (Radix radio group, the look is the screen's)"
        cells={{ selected: <ChoiceCell /> }}
      />
      <Specimen
        name="Switch, Checkbox (radix-maia)"
        cells={{ selected: <SwitchCell />, disabled: <SwitchCell disabled /> }}
      />
      <Specimen
        name="TimePicker (Avara time-picker, scroll-snap columns)"
        note="Roll a column, or Tab to it and use the arrow keys, Home, End or the digits."
        cells={{ default: <TimeCell /> }}
      />
      <Specimen
        name="Item (Avara item)"
        cells={{
          default: <Item title="A line" description="and its quiet line" />,
          pressed: (
            <Item
              variant="compact"
              title="A compact line that is pressed"
              description="the accent face"
              onClick={noop}
            />
          ),
          selected: (
            <Item variant="card" title="A card" description="A card that stands on its own." />
          ),
        }}
      />
      <Specimen
        name="ConfirmDialog (Avara modal on Radix AlertDialog), FullLayer (Avara dialog, full)"
        cells={{
          default: <DialogCell two={false} />,
          selected: <DialogCell two />,
          focus: <LayerCell />,
        }}
      />
    </>
  );
}
