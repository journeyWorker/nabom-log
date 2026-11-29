import type { FlushStop } from "../outbox/index.ts";

/**
 * Sends what waits on the device and waits for the answers for as long as `limit` allows (ms), also when another window of
 * the device is the one that sends (`elsewhere`): it asks again every `recheck` ms until the line has gone or the time is
 * out. Once the time is out it asks no more: the loop that was waiting is let go with the call, not left to ask for ever.
 */
export const sendAllWithin = async (
  run: () => Promise<FlushStop | undefined>,
  limit: number,
  recheck: number,
): Promise<void> => {
  let over = false;
  const { promise: late, resolve } = Promise.withResolvers<void>();
  const limitTimer = setTimeout(() => {
    over = true;
    resolve();
  }, limit);
  const sending = async (): Promise<void> => {
    while (!over && (await run()) === "elsewhere") {
      if (over) return;
      const { promise: next, resolve: ready } = Promise.withResolvers<void>();
      setTimeout(ready, recheck);
      await next;
    }
  };
  try {
    await Promise.race([sending(), late]);
  } finally {
    over = true;
    clearTimeout(limitTimer);
  }
};
