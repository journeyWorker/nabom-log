import { useState } from "react";
import {
  NativeSelect,
  NativeSelectOption,
  RoundCheck,
  Segmented,
  TextArea,
  TextField,
} from "~/shared/ui/index.ts";
import { Specimen } from "./specimen.tsx";

const OPTIONS = [
  { value: "a", label: "One" },
  { value: "b", label: "Two" },
  { value: "c", label: "Three" },
] as const;
type Option = (typeof OPTIONS)[number]["value"];

function SegmentedCell({ initial }: { readonly initial: Option | null }) {
  const [value, setValue] = useState<Option | null>(initial);
  return <Segmented options={OPTIONS} value={value} onValueChange={setValue} aria-label="choice" />;
}

function TextCell({ error, many }: { readonly error?: string; readonly many?: boolean }) {
  const [value, setValue] = useState("a title");
  const Field = many === true ? TextArea : TextField;
  return <Field label="Label" value={value} onValueChange={setValue} error={error} />;
}

export function FieldSections() {
  return (
    <>
      <Specimen
        name="Segmented (one choice of a few)"
        note="The focus of a field or a radio is the keyboard's: Tab to it."
        cells={{
          default: <SegmentedCell initial={null} />,
          selected: <SegmentedCell initial="b" />,
        }}
      />
      <Specimen
        name="TextField, TextArea"
        note="Click or Tab into a field for its focus face."
        cells={{
          default: <TextCell />,
          error: <TextCell error="What went wrong, and what to do." />,
          selected: <TextCell many />,
        }}
      />
      <Specimen
        name="RoundCheck"
        cells={{
          default: <RoundCheck aria-label="unchecked" />,
          disabled: <RoundCheck aria-label="disabled" disabled />,
          selected: <RoundCheck aria-label="checked" defaultChecked />,
          error: <RoundCheck aria-label="invalid" aria-invalid />,
        }}
      />
      <Specimen
        name="NativeSelect"
        cells={{
          default: (
            <NativeSelect aria-label="day" defaultValue="1">
              <NativeSelectOption value="1">1</NativeSelectOption>
              <NativeSelectOption value="2">2</NativeSelectOption>
            </NativeSelect>
          ),
          disabled: (
            <NativeSelect aria-label="day" disabled>
              <NativeSelectOption value="1">1</NativeSelectOption>
            </NativeSelect>
          ),
          error: (
            <NativeSelect aria-label="day" aria-invalid>
              <NativeSelectOption value="1">1</NativeSelectOption>
            </NativeSelect>
          ),
        }}
      />
    </>
  );
}
