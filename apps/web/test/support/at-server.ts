import { expect } from "vite-plus/test";
import { waitFor, waitingWrites } from "./dom.tsx";

/**
 * Waits until `held` is true of the server and no write is left on the device. Unlike `untilSettled` it stands no 600ms
 * for what the screen draws after: a test that goes on to read the screen waits for what it reads.
 */
export const untilAtServer = (held: () => boolean): Promise<void> =>
  waitFor(
    async () => {
      expect(held()).toBe(true);
      expect(await waitingWrites()).toEqual([]);
    },
    { timeout: 8000 },
  );
