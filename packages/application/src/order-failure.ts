import { ORDER_REFUSAL_MESSAGES } from "@nabom/contract";
import type { OrderRefusal } from "@nabom/domain";
import { InputInvalid } from "@nabom/kernel";

/** The failure of an order a list's rule refused: the same words for every list (the routines, the emotions, the schedule's). */
export const orderFailureOf = (reason: OrderRefusal) =>
  new InputInvalid({ message: ORDER_REFUSAL_MESSAGES[reason], field: "/order" });
