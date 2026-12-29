import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import type { ProductFields } from "./validation.js";
import { products } from "./warehouse.schema.js";

/** Lists all Products ordered by SKU. */
export function listProducts(db: AppDatabase) {
  return db.select().from(products).orderBy(products.sku).all();
}

export function addProduct(db: AppDatabase, fields: ProductFields) {
  const product = db
    .insert(products)
    .values(fields)
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  if (!product) {
    throw skuTaken();
  }
  return product;
}

function skuTaken(): HttpError {
  return new HttpError(409, "SKU_TAKEN", "Another Product has this SKU");
}
