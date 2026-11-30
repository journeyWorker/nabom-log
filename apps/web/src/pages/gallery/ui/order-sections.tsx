import { useState } from "react";
import {
  Badge,
  Button,
  ChoiceCard,
  ChoiceGroup,
  Item,
  Progress,
  ProgressRing,
  ReorderList,
  Spinner,
  StepperContent,
  StepperDots,
} from "~/shared/ui/index.ts";
import { Specimen, Wide } from "./specimen.tsx";

const noop = (): void => {};

const ROWS = [
  { id: "walk", name: "Walk" },
  { id: "read", name: "Read" },
  { id: "water", name: "Water the plants" },
];

function ReorderCell() {
  const [rows, setRows] = useState(ROWS);
  return (
    <ReorderList
      items={rows}
      keyOf={(row) => row.id}
      labels={{ up: (row) => `${row.name} up`, down: (row) => `${row.name} down` }}
      onReorder={(ids) => setRows(ids.flatMap((id) => rows.filter((row) => row.id === id)))}
      rowClassName="border-b border-border"
    >
      {(row) => <Item title={row.name} onClick={noop} className="min-w-0 flex-1" />}
    </ReorderList>
  );
}

const STEPS = ["What was done", "The face", "The line", "The diary", "The card"];

function StepperCell() {
  const [at, setAt] = useState(1);
  return (
    <div className="flex flex-col gap-3">
      <StepperDots at={at} total={STEPS.length} label={`${at + 1}/${STEPS.length}`} />
      <StepperContent step={STEPS[at] ?? ""} at={at}>
        <p className="rounded-surface bg-tile p-4 text-body">{STEPS[at]}</p>
      </StepperContent>
      <div className="flex gap-2">
        <Button variant="outline" size="touch" disabled={at === 0} onClick={() => setAt(at - 1)}>
          Back
        </Button>
        <Button size="touch" disabled={at === STEPS.length - 1} onClick={() => setAt(at + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

const FACES = [
  { id: "glad", face: "😊", name: "Glad" },
  { id: "calm", face: "😌", name: "Calm" },
  { id: "tired", face: "😪", name: "Tired" },
  { id: "proud", face: "🥹", name: "Proud" },
];

function ChoiceCell({ disabled = false }: { readonly disabled?: boolean }) {
  const [value, setValue] = useState("calm");
  return (
    <ChoiceGroup
      aria-label="the day's face"
      value={value}
      onValueChange={setValue}
      disabled={disabled}
      className="grid grid-cols-4 gap-2"
    >
      {FACES.map((each) => (
        <ChoiceCard
          key={each.id}
          value={each.id}
          label={each.name}
          icon={<span className="text-title">{each.face}</span>}
        />
      ))}
    </ChoiceGroup>
  );
}

/** Stage 3 of the Avara redesign: the order of a list, the steps of the look back, the cards to choose from, the bars. */
export function OrderSections() {
  return (
    <>
      <Wide
        name="ReorderList (Avara draggable-card-list, motion)"
        note="Carried by the six dots: the row lifts onto the card face and the others make room. Tab reaches up and down over the row's end; the first row has no up and the last no down."
        cells={{ default: <ReorderCell /> }}
      />
      <Specimen
        name="Stepper (Avara stepper): dots, and the body that comes in"
        note="Next comes 24px from the right, back from the left, 200ms; the dots and the buttons stand still. Reduced motion: at once."
        cells={{
          default: (
            <div className="col-span-2">
              <StepperCell />
            </div>
          ),
        }}
      />
      <Specimen
        name="ChoiceCard (Avara radio-button, icon-cards)"
        note="The chosen card is selected-mark; arrows choose the next one."
        cells={{
          selected: (
            <div className="col-span-2">
              <ChoiceCell />
            </div>
          ),
          disabled: (
            <div className="col-span-2">
              <ChoiceCell disabled />
            </div>
          ),
        }}
      />
      <Specimen
        name="Progress (Avara progress, bar and circular), Badge (Avara ui-badge)"
        note="The value as it is (D83). A ring waits as a turning mark until the sending has a value."
        cells={{
          default: (
            <Progress value={9} max={12} aria-label="Walk 9 of 12 days">
              <span className="text-body">Walk 9 of 12 days</span>
            </Progress>
          ),
          pending: (
            <div className="flex items-center gap-3">
              <Spinner aria-label="waiting" className="size-6" />
              <ProgressRing value={40} aria-label="40%" />
              <ProgressRing value={100} aria-label="100%" />
            </div>
          ),
          selected: (
            <div className="flex flex-wrap gap-2">
              <Badge>D-3</Badge>
              <Badge variant="secondary">Today</Badge>
              <Badge
                variant="secondary"
                className="bg-kind-anniversary-soft text-kind-anniversary-ink"
              >
                D-17
              </Badge>
              <Badge variant="outline">Hidden</Badge>
            </div>
          ),
        }}
      />
    </>
  );
}
