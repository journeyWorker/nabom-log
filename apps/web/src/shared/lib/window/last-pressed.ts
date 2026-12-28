import type { Box } from "./place-beside.ts";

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

/**
 * The box of what was pressed last, if it is still in the page: as it is laid out. A button sinks round its middle while
 * it is pressed (`active:scale`) and is still on its way back as the sheet opens, and the sheet would stand by the sunk one.
 */
export const lastPressedBox = (): Box | undefined => {
  if (pressed?.isConnected !== true) return undefined;
  const seen = pressed.getBoundingClientRect();
  if (!(pressed instanceof HTMLElement)) return seen;
  const { offsetWidth: width, offsetHeight: height } = pressed;
  const left = seen.left + (seen.width - width) / 2;
  const top = seen.top + (seen.height - height) / 2;
  return { left, top, right: left + width, bottom: top + height };
};
