/**
 * Something taken with the mouse and carried (a row by its handle) selects no text of the page on its way, as the browser's
 * own selection by a drag would: the page selects nothing until the button is let go, and what was selected by then is
 * let go too.
 */
export const holdSelection = (): void => {
  const page = document.documentElement.style;
  page.userSelect = "none";
  page.webkitUserSelect = "none";
  const release = (): void => {
    page.userSelect = "";
    page.webkitUserSelect = "";
    window.getSelection()?.removeAllRanges();
  };
  window.addEventListener("pointerup", release, { once: true });
  window.addEventListener("pointercancel", release, { once: true });
};
