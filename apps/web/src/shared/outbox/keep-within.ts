import type { Transaction } from "dexie";
import { reportHandled } from "../telemetry/index.ts";
import { StoreSilent } from "./db.ts";

/** A store that did not answer in time must not keep a write it was too late to acknowledge. */
export const keepWithin = async <Kept>(
  owner: string,
  within: number | undefined,
  write: (withinTransaction: (own: Transaction) => Promise<Kept>) => Promise<Kept>,
  keep: () => Promise<Kept>,
): Promise<Kept> => {
  let transaction: Transaction | undefined;
  let givenUp = false;
  const { promise: silent, reject } = Promise.withResolvers<never>();
  const keeping = write((own) => {
    transaction = own;
    if (givenUp) {
      own.abort();
      throw new StoreSilent(owner);
    }
    return keep();
  });
  const timer =
    within === undefined
      ? undefined
      : setTimeout(() => {
          givenUp = true;
          try {
            transaction?.abort();
          } catch (error) {
            // the store is already committing the row: it is kept, and `keeping` says so
            givenUp = false;
            reportHandled("device-store", error, ["InvalidStateError"]);
            return;
          }
          reject(new StoreSilent(owner));
        }, within);
  try {
    return await Promise.race([keeping, silent]);
  } catch (error) {
    throw givenUp ? new StoreSilent(owner) : error;
  } finally {
    clearTimeout(timer);
  }
};
