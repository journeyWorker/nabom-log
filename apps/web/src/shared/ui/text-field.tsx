import { cn } from "../lib/classes/index.ts";
import { useId, type ReactNode, type Ref } from "react";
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

/** The ids that tie a label and an error to their control. */
interface FieldIds {
  readonly control: string;
  readonly error: string;
}

/**
 * The label, the control and the error of one field (Avara's `form` field: the label over the control, the error under
 * it). The label names the control (`htmlFor`), and the error, while there is one, marks it invalid and is read after
 * it (`aria-describedby`); shadcn's `Field` lays them out.
 */
function FieldFrame({
  label,
  hideLabel,
  error,
  className,
  note,
  ids,
  children,
}: Pick<FieldProps, "label" | "hideLabel" | "error" | "className" | "note"> & {
  readonly ids: FieldIds;
  readonly children: ReactNode;
}) {
  const name = (
    <Label htmlFor={ids.control} className={hideLabel === true ? "sr-only" : undefined}>
      {label}
    </Label>
  );
  return (
    <Field className={cn("gap-1", className)} data-invalid={error !== undefined}>
      {note === undefined ? (
        name
      ) : (
        <div className="flex items-center justify-between gap-2">
          {name}
          {note}
        </div>
      )}
      {children}
      {error !== undefined && <FieldError id={ids.error}>{error}</FieldError>}
    </Field>
  );
}

/** What a control of a field carries: its id, its name, and whether it is wrong and where that is said. */
const controlProps = (props: FieldProps, ids: FieldIds) => ({
  id: ids.control,
  name: props.name,
  "aria-invalid": props.error !== undefined ? true : undefined,
  "aria-describedby": props.error !== undefined ? ids.error : undefined,
});

const useFieldIds = (): FieldIds => {
  const id = useId();
  return { control: `${id}-control`, error: `${id}-error` };
};

/** A one-line field, 44px high, 16px text (a smaller one makes iOS Safari zoom in). */
export function TextField(props: FieldProps) {
  const ids = useFieldIds();
  return (
    <FieldFrame {...props} ids={ids}>
      <Input
        {...controlProps(props, ids)}
        value={props.value}
        onChange={(event) => props.onValueChange(event.target.value)}
        // what is written here (a title, a name) is no address, card or password: the keyboard keeps its autofill bar (which takes a line of the room above the keys) away
        autoComplete="off"
        autoFocus={props.autoFocus === true}
        placeholder={props.placeholder}
        enterKeyHint={props.enterKeyHint}
        maxLength={props.maxLength}
      />
    </FieldFrame>
  );
}

/** A several-line field that keeps what was typed when something goes wrong; `maxLines` stops its growing. */
export function TextArea(props: FieldProps) {
  const ids = useFieldIds();
  return (
    <FieldFrame {...props} ids={ids}>
      <Textarea
        {...controlProps(props, ids)}
        ref={props.inputRef}
        value={props.value}
        onChange={(event) => props.onValueChange(event.target.value)}
        autoComplete="off"
        autoFocus={props.autoFocus === true}
        placeholder={props.placeholder}
        className={cn(
          props.compact === true ? "min-h-24" : "min-h-36",
          props.large === true && "text-subtitle",
        )}
        // the lines of the field's own line height, and its 12px of padding above and below
        style={
          props.maxLines === undefined
            ? undefined
            : { maxHeight: `calc(${props.maxLines}lh + 1.5rem)`, overflowY: "auto" }
        }
        maxLength={props.maxLength}
      />
    </FieldFrame>
  );
}
