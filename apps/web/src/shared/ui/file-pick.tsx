import { useRender } from "@base-ui/react/use-render";
import { useRef, type ComponentProps, type ReactElement } from "react";

/**
 * What opens the device's file chooser: the element given to `render` (a `Button`, a `Pressable`) is the trigger, and
 * a click on it opens the chooser; the choice is `onFilesChange`. The chooser's input is kept off the screen and out
 * of the tab order, so the trigger is the one control a reader and the keyboard find. A trigger that is `disabled`
 * takes no click and so opens nothing.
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
  const trigger = useRender({
    defaultTagName: "button",
    render,
    props: {
      children,
      onClick: () => {
        input.current?.click();
      },
    },
  });
  return (
    <>
      {trigger}
      <input
        ref={input}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept.join(",")}
        multiple={multiple}
        onChange={(event) => {
          const chosen = [...(event.currentTarget.files ?? [])];
          // the same file chosen twice in a row is a change again
          event.currentTarget.value = "";
          if (chosen.length > 0) onFilesChange(chosen);
        }}
      />
    </>
  );
}
