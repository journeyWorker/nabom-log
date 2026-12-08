import { Slot as SlotPrimitive } from "radix-ui";
import {
  cloneElement,
  useRef,
  type ComponentProps,
  type MouseEvent,
  type ReactElement,
} from "react";

/**
 * What opens the device's file chooser: the element given to `render` (a `Button`, a `Pressable`) is the trigger, and
 * a click on it opens the chooser; the choice is `onFilesChange`. The chooser's input is kept off the screen and out
 * of the tab order, so the trigger is the one control a reader and the keyboard find. A trigger that is `disabled`
 * takes no click and so opens nothing. The trigger takes the click through Radix `Slot`, which keeps a click of its own.
 */
export function FilePick({
  accept,
  multiple = false,
  onFilesChange,
  render,
  children,
}: {
  /** What the chooser offers: extensions (`.zip`) and media types (`image/jpeg`). */
  readonly accept: ReadonlyArray<string>;
  readonly multiple?: boolean;
  /** The files chosen, in the order the chooser gave them; not called when the chooser was left with none. */
  readonly onFilesChange: (files: ReadonlyArray<File>) => void;
  /** The trigger, as an element: `render={<Button size="touch" />}`. */
  readonly render: ReactElement<ComponentProps<"button">>;
  readonly children: ComponentProps<"button">["children"];
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <SlotPrimitive.Slot
        onClick={(event: MouseEvent) => {
          // a trigger that waits (`pending`) cancels its click, and opens nothing
          const chooser = input.current;
          if (event.defaultPrevented || chooser === null) return;
          // Keep the selection during intake; choosing the same file again must still be a change.
          chooser.value = "";
          chooser.click();
        }}
      >
        {cloneElement(render, undefined, children)}
      </SlotPrimitive.Slot>
      <input
        ref={input}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept.join(",")}
        multiple={multiple}
        onChange={(event) => {
          const chosen = [...(event.currentTarget.files ?? [])];
          if (chosen.length > 0) onFilesChange(chosen);
        }}
      />
    </>
  );
}
