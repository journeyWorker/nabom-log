import {
  WheelPicker,
  WheelPickerWrapper,
  type WheelPickerOption,
  type WheelPickerValue,
} from "@ncdai/react-wheel-picker";
import "@ncdai/react-wheel-picker/style.css";

/** The height of a line of a wheel: the 44px of a target. */
const LINE = 44;

/** Lines of a wheel that stand on its ring (a multiple of four, which the library asks): the middle one and four above and under it show. */
const RING = 16;

/** What the library draws on the chosen line and on the others: the product's own type and colours (tokens only). */
const CLASS_NAMES = {
  optionItem: "tabular text-body text-muted-foreground",
  highlightWrapper: "rounded-md selected-mark",
  highlightItem: "tabular text-body font-bold text-foreground",
} as const;

export interface WheelColumn<Value extends WheelPickerValue> {
  readonly key: string;
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string }>;
  readonly value: Value;
  readonly onValueChange: (value: Value) => void;
}

/**
 * The wheels of a picker side by side, each rolled by a finger, the mouse wheel or the arrow keys (`@ncdai/react-wheel-picker`,
 * which only this file imports). They are a pointing device's way to a value: the library marks nothing for a screen
 * reader (no role, no name, no value), so a sheet that has wheels also has fields for the same value, and these are
 * hidden from a reader (`aria-hidden`) rather than read as bare boxes.
 */
export function Wheels<Value extends WheelPickerValue>({
  columns,
}: {
  readonly columns: ReadonlyArray<WheelColumn<Value>>;
}) {
  return (
    /* a vertical drag on a wheel rolls it: the sheet's own swipe to close is left out of it (Base UI's `data-base-ui-swipe-ignore`) */
    <div aria-hidden data-slot="wheels" data-base-ui-swipe-ignore="">
      <WheelPickerWrapper className="touch-none">
        {columns.map((column) => (
          <WheelPicker<Value>
            key={column.key}
            options={column.options.map((option): WheelPickerOption<Value> => ({ ...option }))}
            value={column.value}
            onValueChange={column.onValueChange}
            optionItemHeight={LINE}
            visibleCount={RING}
            classNames={CLASS_NAMES}
          />
        ))}
      </WheelPickerWrapper>
    </div>
  );
}
