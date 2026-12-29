import { validationError } from "../../shared/http/errors.js";
import { products, type Unit } from "./warehouse.schema.js";

export interface ProductFields {
  /** Always uppercase. */
  sku: string;
  name: string;
  unit: Unit;
}

/** Checks an untrusted body that adds a Product and ignores any other fields in it. */
export function parseProduct(body: unknown): ProductFields {
  const { sku, name, unit } = (body ?? {}) as Record<string, unknown>;
  return { sku: parseSku(sku), name: parseName(name), unit: parseUnit(unit) };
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
  const units = products.unit.enumValues;
  if (!(units as unknown[]).includes(unit)) {
    throw validationError(`Unit must be one of: ${units.join(", ")}`);
  }
  return unit as Unit;
}
