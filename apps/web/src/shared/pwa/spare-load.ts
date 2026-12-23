/**
 * Loads of parts the page can do without: the library that counts a repeat's days, PostHog. When such a part cannot be
 * had (no connection, a newer build's files on the server) the page is left as it is, and whoever asked hears why:
 * drawing the page again would be a change nobody made (D40), and with no connection it would be the browser's own page.
 * Any other part that is gone draws the page again as it always does, in the meantime too (`listenForStaleChunks`).
 *
 * That listener keeps every failed import to itself (`preventDefault`), and Vite then ends the import with nothing in
 * place of its error: nothing is how a spare part that could not be had is known here.
 */

/** How many of them are on their way, and how many failed that the listener has not heard of yet. */
let onTheirWay = 0;
let failed = 0;

/** `load` is one `import()`: of several together, the ones that failed would not be seen. */
export const loadSpare = async <Part extends object>(load: () => Promise<Part>): Promise<Part> => {
  onTheirWay += 1;
  try {
    const part: Part | undefined = await load();
    if (part !== undefined) return part;
    failed += 1;
    throw new Error("a part the page can do without could not be loaded");
  } finally {
    onTheirWay -= 1;
  }
};

export const isSpareOnItsWay = (): boolean => onTheirWay > 0;

/** Whether an import that has just failed was a spare one: known by the task after the one it failed in, and said once for each. */
export const takeSpareFailure = (): boolean => {
  if (failed === 0) return false;
  failed -= 1;
  return true;
};
