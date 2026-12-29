import { validationError } from "../../shared/http/errors.js";
import type { Unit } from "./warehouse.schema.js";

/**
 * Converts a quantity to the whole thousandths it is stored in.
 * Rejects one that is more precise than its Unit allows instead of rounding it.
 */
export function toThousandths(quantity: number, unit: Unit): number {
  if (unit === "pcs" && !Number.isInteger(quantity)) {
    throw validationError("Quantity in pcs must be a whole number");
  }
  const thousandths = Math.round(quantity * 1000);
  // Multiplying can be inexact, but dividing gives back the same number exactly
  // when it had at most 3 decimal places.
  if (fromThousandths(thousandths) !== quantity) {
    throw validationError(`Quantity in ${unit} must have at most 3 decimal places`);
  }
  return thousandths;
}

export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}
