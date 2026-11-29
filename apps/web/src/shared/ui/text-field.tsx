import { Field as FieldPrimitive } from "@base-ui/react/field";
import type { ReactNode, Ref } from "react";
import { Field, FieldError } from "./field.tsx";
import { Input } from "./input.tsx";
import { Label } from "./label.tsx";
import { Textarea } from "./textarea.tsx";

interface FieldProps {
  readonly label: string;
  /** The label is for a reader only: the field stands in a line that names it (an inline add). */
  readonly hideLabel?: boolean;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  /** What went wrong, in a short sentence with what to do; shown under the field. */
  readonly error?: string | undefined;
  readonly maxLength?: number;
  /** A field of several lines: it grows with what is typed up to this many lines, and scrolls inside after. */
  readonly maxLines?: number;
  readonly autoFocus?: boolean;
  /** What stands in the empty field (it is not the label: the label is read by a reader, this is only seen). */
  readonly placeholder?: string;
  /** The label of the soft keyboard's Enter: `done` for a field that is added to a list with it. */
  readonly enterKeyHint?: "enter" | "done" | "send";
  /** A field of several lines that begins at three lines (the room of a note), not six. */
  readonly compact?: boolean;
  /** A writing surface: the text is 17px (`subtitle`) at every width, as a page that is only for writing has it. */
  readonly large?: boolean;
  /** The control itself, for a screen that moves the focus to it (to what an error is about). */
  readonly inputRef?: Ref<HTMLTextAreaElement>;
  readonly name?: string;
  readonly className?: string;
  /** At the right end of the label's line, as tall as the label: what a page says of the field's words (`DraftNote`). */
  readonly note?: ReactNode;
}

/**
 * The label, the control and the error of one field. Base UI's `Field` ties the label to the control, marks it
 * invalid and reads the error after it through `aria-describedby`; shadcn's `Field` lays them out.
 */
function FieldFrame({
  label,
  hideLabel,
  error,
  name,
  className,
  note,
  children,
}: Pick<FieldProps, "label" | "hideLabel" | "error" | "name" | "className" | "note"> & {
  readonly children: ReactNode;
}) {
  return (
    <FieldPrimitive.Root invalid={error !== undefined} name={name} className={className}>
      <Field className="gap-1" data-invalid={error !== undefined}>
        {note === undefined ? (
          <FieldPrimitive.Label render={<Label className={hideLabel ? "sr-only" : undefined} />}>
            {label}
          </FieldPrimitive.Label>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <FieldPrimitive.Label render={<Label className={hideLabel ? "sr-only" : undefined} />}>
              {label}
            </FieldPrimitive.Label>
            {note}
          </div>
        )}
        {children}
        <FieldPrimitive.Error match={error !== undefined} render={<FieldError />}>
          {error}
        </FieldPrimitive.Error>
      </Field>
    </FieldPrimitive.Root>
  );
}

/* shadcn's Input and Textarea come as a pill tinted with the edge colour; here an input is a sheet of paper (`card`)
   with the 1px `input` edge they already have, and `rounded-md` (docs/design/system/tokens.md "모서리") */
const SURFACE = "rounded-md bg-card";

/** A one-line field, 44px high, 16px text (a smaller one makes iOS Safari zoom in). */
export function TextField(props: FieldProps) {
  return (
    <FieldFrame {...props}>
      <Input
        value={props.value}
        onChange={(event) => props.onValueChange(event.target.value)}
        // what is written here (a title, a name) is no address, card or password: the keyboard keeps its autofill bar (which takes a line of the room above the keys) away
        autoComplete="off"
        autoFocus={props.autoFocus === true}
        placeholder={props.placeholder}
        enterKeyHint={props.enterKeyHint}
        className={`${SURFACE} h-target px-4 md:text-base`}
        maxLength={props.maxLength}
      />
    </FieldFrame>
  );
}

/** A several-line field that keeps what was typed when something goes wrong; `maxLines` stops its growing. */
export function TextArea(props: FieldProps) {
  return (
    <FieldFrame {...props}>
      <FieldPrimitive.Control
        value={props.value}
        onValueChange={props.onValueChange}
        render={
          <Textarea
            ref={props.inputRef}
            autoComplete="off"
            autoFocus={props.autoFocus === true}
            placeholder={props.placeholder}
            className={`${SURFACE} ${props.compact === true ? "min-h-24" : "min-h-36"} px-4 ${props.large === true ? "text-subtitle md:text-subtitle" : "md:text-base"}`}
            // the lines of the field's own line height, and its 12px of padding above and below
            style={
              props.maxLines === undefined
                ? undefined
                : { maxHeight: `calc(${props.maxLines}lh + 1.5rem)`, overflowY: "auto" }
            }
            maxLength={props.maxLength}
          />
        }
      />
    </FieldFrame>
  );
}
