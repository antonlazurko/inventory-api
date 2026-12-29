import { validationError } from "../../shared/http/errors.js";
import { movements, type MovementType, products, type Unit } from "./warehouse.schema.js";

export interface ProductFields {
  /** Always uppercase. */
  sku: string;
  name: string;
  unit: Unit;
}

export interface MovementFields {
  type: MovementType;
  /** Its precision still has to be checked, because that depends on the Product's Unit. */
  quantity: number;
  comment: string | null;
}

const maxQuantity = 1_000_000;

/** Checks an untrusted body that adds a Product and ignores any other fields in it. */
export function parseProduct(body: unknown): ProductFields {
  const { sku, name, unit } = (body ?? {}) as Record<string, unknown>;
  return { sku: parseSku(sku), name: parseName(name), unit: parseUnit(unit) };
}

/** Checks an untrusted body that records a Movement and ignores any other fields in it. */
export function parseMovement(body: unknown): MovementFields {
  const { type, quantity, comment } = (body ?? {}) as Record<string, unknown>;
  return {
    type: parseOneOf(movements.type.enumValues, type, "Type"),
    quantity: parseQuantity(quantity),
    comment: parseComment(comment),
  };
}

function parseSku(sku: unknown): string {
  if (typeof sku !== "string" || !/^[A-Za-z0-9._/-]{1,64}$/.test(sku)) {
    throw validationError(
      "SKU must have 1 to 64 characters: Latin letters, digits, '.', '_', '-' or '/'",
    );
  }
  return sku.toUpperCase();
}

function parseName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!/^.{1,200}$/su.test(trimmed)) {
    throw validationError("Name must have 1 to 200 characters");
  }
  return trimmed;
}

function parseUnit(unit: unknown): Unit {
  return parseOneOf(products.unit.enumValues, unit, "Unit");
}

function parseQuantity(quantity: unknown): number {
  if (typeof quantity !== "number" || !(quantity > 0 && quantity <= maxQuantity)) {
    throw validationError(
      `Quantity must be a number greater than 0 and at most ${maxQuantity}`,
    );
  }
  return quantity;
}

function parseComment(comment: unknown): string | null {
  if (comment === undefined || comment === null) {
    return null;
  }
  if (typeof comment !== "string" || !/^.{0,500}$/su.test(comment.trim())) {
    throw validationError("Comment must be text of at most 500 characters");
  }
  return comment.trim() || null;
}

function parseOneOf<Value extends string>(
  allowed: readonly Value[],
  value: unknown,
  label: string,
): Value {
  if (!(allowed as readonly unknown[]).includes(value)) {
    throw validationError(`${label} must be one of: ${allowed.join(", ")}`);
  }
  return value as Value;
}
