import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { fromThousandths } from "./quantity.js";
import type { ProductFields } from "./validation.js";
import { movements, products } from "./warehouse.schema.js";

/** The database itself or a transaction in it. */
type Readable = Pick<AppDatabase, "select">;

/** Lists all Products with their Stock, ordered by SKU. */
export function listProducts(db: AppDatabase) {
  return selectProducts(db).orderBy(products.sku).all().map(withStock);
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
  return { ...product, stock: 0 };
}

/** Finds a Product with its Stock, or answers the request with an error. */
export function getProduct(db: Readable, id: number) {
  const row = selectProducts(db).where(eq(products.id, id)).get();
  if (!row) {
    throw productNotFound();
  }
  return withStock(row);
}

export function productNotFound(): HttpError {
  return new HttpError(404, "PRODUCT_NOT_FOUND", "Product does not exist");
}

function skuTaken(): HttpError {
  return new HttpError(409, "SKU_TAKEN", "Another Product has this SKU");
}

/** Stock is always calculated from the Movements, so it cannot disagree with them. */
function selectProducts(db: Readable) {
  return db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      stockThousandths: sql<number>`coalesce(sum(
        case ${movements.type}
          when 'receipt' then ${movements.thousandths}
          when 'write-off' then -${movements.thousandths}
        end
      ), 0)`,
    })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .$dynamic();
}

function withStock<Row extends { stockThousandths: number }>(row: Row) {
  const { stockThousandths, ...product } = row;
  return { ...product, stock: fromThousandths(stockThousandths) };
}
