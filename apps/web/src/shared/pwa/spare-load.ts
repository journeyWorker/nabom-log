/**
 * Loads of parts the page can do without: the library that counts a repeat's days, PostHog. When such a part cannot be
 * had (no connection, a newer build's files on the server) the page is left as it is, and whoever asked hears why:
 * drawing the page again would be a change nobody made (D40), and with no connection it would be the browser's own page.
 * Any other part that is gone draws the page again as it always does, in the meantime too (`listenForStaleChunks`).
 */

/** How many of them are on their way, and what the ones that failed failed with. */
let onTheirWay = 0;
const errors = new WeakSet<object>();

export const loadSpare = async <Part>(load: () => Promise<Part>): Promise<Part> => {
  onTheirWay += 1;
  try {
    return await load();
  } catch (error) {
    if (typeof error === "object" && error !== null) errors.add(error);
    throw error;
  } finally {
    onTheirWay -= 1;
  }
};

export const isSpareOnItsWay = (): boolean => onTheirWay > 0;

/** Whether `error` is what a spare load failed with: known by the task after the one it failed in. */
export const isSpareError = (error: object): boolean => errors.has(error);
