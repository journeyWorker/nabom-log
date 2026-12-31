import { Duration } from "effect";
import { afterDelay } from "../runtime/index.ts";

const REVOKE_AFTER = Duration.minutes(1);

/**
 * Puts a file on the device: the one place that does. The browser's own download is what every browser has, iOS Safari
 * included: an object URL on a link with `download`. (The File System Access API, which could write a large file to disk
 * as it is made, is only in desktop Chrome and Edge, so it would be a second way to test for no one the first does not
 * serve.) The click has to come from a press the person just made: callers call this from the handler of the button, or
 * after one that was pressed a moment ago.
 */
export const saveFile = (file: Blob, name: string): void => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // the browser reads the file when the click is handled and a large one for a while after: let go of it a minute later
  afterDelay(REVOKE_AFTER, () => URL.revokeObjectURL(url));
};
