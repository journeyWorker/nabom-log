/**
 * What a wait does to the form it is in: while a button of a form is waited for (`Button pending`), every other control
 * of that form is locked: it takes no focus, no key and no press, it is drawn at half strength (`[data-locked]`, in
 * `index.css`) and what is typed in it stays where it is. The scope is the button's `<form>`, or for a screen that is
 * one form without being a `<form>` (the import) the nearest ancestor marked `data-form-scope`. The pending button is
 * not locked: it keeps its place and its focus. Nor is a button that stops the wait (`data-stops-wait`: `그만두기` of a
 * transfer): a wait the person cannot end is a screen that is stuck.
 */

const CONTROLS =
  "input, textarea, select, button, [role=radio], [role=checkbox], [role=switch], [role=combobox], [contenteditable=true]";

/** A field that is typed in: it is made read-only, so what is in it is kept and sent as it is. */
const TYPED =
  "textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=hidden])";

/** A control the browser knows to be disabled. */
const NATIVE = "button, select, input[type=checkbox], input[type=radio], input[type=file]";

interface Held {
  holders: number;
  readonly undo: () => void;
}

const held = new Map<HTMLElement, Held>();

/** The controls of `scope` that a wait locks: all of them but the ones that are waited for. */
const controlsOf = (scope: HTMLElement): ReadonlyArray<HTMLElement> => {
  const found = new Set<Element>(scope.querySelectorAll(CONTROLS));
  // a control of the form that stands outside of it (`form="id"`)
  if (scope instanceof HTMLFormElement) for (const control of scope.elements) found.add(control);
  return [...found].filter(
    (control): control is HTMLElement =>
      control instanceof HTMLElement &&
      control.closest("[data-pending], [data-stops-wait]") === null &&
      control.getAttribute("type") !== "hidden",
  );
};

const lock = (scope: HTMLElement): (() => void) => {
  const focused = document.activeElement;
  const undone: Array<() => void> = [];
  for (const control of controlsOf(scope)) {
    const wasInert = control.hasAttribute("inert");
    const wasAriaDisabled = control.getAttribute("aria-disabled");
    /* the control as the field that is typed in, and as the one the browser can disable: none when it is not */
    const typed =
      (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) &&
      control.matches(TYPED)
        ? control
        : undefined;
    const native =
      (control instanceof HTMLButtonElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLInputElement) &&
      control.matches(NATIVE)
        ? control
        : undefined;
    const wasReadOnly = typed?.readOnly === true;
    const wasDisabled = native?.disabled === true;
    control.setAttribute("inert", "");
    control.setAttribute("data-locked", "");
    if (typed !== undefined) typed.readOnly = true;
    if (native !== undefined) native.disabled = true;
    else control.setAttribute("aria-disabled", "true");
    undone.push(() => {
      if (!wasInert) control.removeAttribute("inert");
      control.removeAttribute("data-locked");
      if (typed !== undefined) typed.readOnly = wasReadOnly;
      if (native !== undefined) native.disabled = wasDisabled;
      else if (wasAriaDisabled === null) control.removeAttribute("aria-disabled");
      else control.setAttribute("aria-disabled", wasAriaDisabled);
    });
  }
  scope.setAttribute("aria-busy", "true");
  return () => {
    for (const undo of undone) undo();
    scope.removeAttribute("aria-busy");
    // the focus a lock took from the control that had it goes back to it
    if (
      focused instanceof HTMLElement &&
      focused.isConnected &&
      (document.activeElement === null || document.activeElement === document.body)
    )
      focused.focus({ preventScroll: true });
  };
};

/** The scope a wait locks for the button `button`: its form, else the nearest `data-form-scope`. */
export const scopeOf = (button: HTMLElement): HTMLElement | null =>
  "form" in button && button.form instanceof HTMLFormElement
    ? button.form
    : button.closest<HTMLElement>("[data-form-scope]");

/**
 * Locks every other control of `scope` until the returned function is called. Waits in the same scope share the lock:
 * it is let go when the last of them ends.
 */
export const lockForm = (scope: HTMLElement): (() => void) => {
  const current = held.get(scope) ?? { holders: 0, undo: lock(scope) };
  current.holders += 1;
  held.set(scope, current);
  return () => {
    current.holders -= 1;
    if (current.holders > 0) return;
    held.delete(scope);
    current.undo();
  };
};
