import { and, eq, ne, sql } from "drizzle-orm";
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

/** Changes the given fields of a Product. Its Unit is locked after the first Movement. */
export function changeProduct(db: AppDatabase, id: number, change: Partial<ProductFields>) {
  // Another process can use the same database. The transaction takes the write lock
  // first, so no Movement can be recorded between the check and the update.
  return db.transaction(
    (tx) => {
      const product = getProduct(tx, id);
      if (change.unit && change.unit !== product.unit && hasMovements(tx, id)) {
        throw new HttpError(
          409,
          "UNIT_LOCKED",
          "The Unit cannot change because the Product has Movements",
        );
      }
      if (change.sku && isSkuOfAnother(tx, id, change.sku)) {
        throw skuTaken();
      }
      tx.update(products).set(change).where(eq(products.id, id)).run();
      return { ...product, ...change };
    },
    { behavior: "immediate" },
  );
}

/** Finds a Product with its Stock, or answers the request with an error. */
export function getProduct(db: Readable, id: number) {
  const row = selectProducts(db).where(eq(products.id, id)).get();
  if (!row) {
    throw productNotFound();
  }
  return withStock(row);
}

/** Answers the request with an error if no Product has this id. */
export function requireProduct(db: Readable, id: number): void {
  if (!db.select({ id: products.id }).from(products).where(eq(products.id, id)).get()) {
    throw productNotFound();
  }
}

export function productNotFound(): HttpError {
  return new HttpError(404, "PRODUCT_NOT_FOUND", "Product does not exist");
}

function hasMovements(db: Readable, productId: number): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}

function isSkuOfAnother(db: Readable, id: number, sku: string): boolean {
  const other = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, id)))
    .get();
  return other !== undefined;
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
