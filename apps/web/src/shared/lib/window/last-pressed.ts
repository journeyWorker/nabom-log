/**
 * What the person pressed last, for what is placed beside it (the small window of a sheet): the element under the
 * pointer when it went down, or the one that has the focus when Enter or Space is pressed. A sheet opens after the
 * press and takes the focus into itself, so it cannot ask who had it.
 */
let pressed: Element | undefined;
let listening = false;

const PRESSABLE = "button, a, [role=button], [role=link], [data-opener]";

const listen = (): void => {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener(
    "pointerdown",
    (event) => {
      pressed =
        event.target instanceof Element
          ? (event.target.closest(PRESSABLE) ?? undefined)
          : undefined;
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Enter" || event.key === " ")
        pressed = document.activeElement?.closest(PRESSABLE) ?? undefined;
    },
    true,
  );
};

/** Starts watching (once); call it where a sheet is made. */
export const watchPresses = listen;

/** The box of what was pressed last, if it is still in the page. */
export const lastPressedBox = (): DOMRect | undefined =>
  pressed?.isConnected === true ? pressed.getBoundingClientRect() : undefined;
