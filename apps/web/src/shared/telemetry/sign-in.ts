/**
 * The press on "Google로 시작" leaves the app for Google and comes back to a page load, so the person who comes back
 * is told from one who only opened the app by a mark kept for the tab (`sessionStorage`) across the trip.
 */
const MARK = "nabom.sign-in-started";

export const markSignInStarted = (): void => {
  try {
    sessionStorage.setItem(MARK, "1");
  } catch {
    // failure-policy: without the mark a sign-in is counted as an open of the app; nothing else depends on it
  }
};

/** True once after a trip to Google that began in this tab. */
export const takeSignInStarted = (): boolean => {
  try {
    const started = sessionStorage.getItem(MARK) !== null;
    sessionStorage.removeItem(MARK);
    return started;
  } catch {
    // failure-policy: see `markSignInStarted`
    return false;
  }
};
