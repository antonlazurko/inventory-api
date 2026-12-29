import { and, desc, eq, getTableColumns, lt } from "drizzle-orm";
import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { employeeNames } from "../auth/index.js";
import { getProduct, requireProduct } from "./products.js";
import { fromThousandths, toThousandths } from "./quantity.js";
import type { HistoryPage, MovementFields } from "./validation.js";
import { movements } from "./warehouse.schema.js";

interface Recorder {
  id: number;
  username: string;
}

/** Records a Movement now. A Write-off cannot be larger than the Product's Stock. */
export function recordMovement(
  db: AppDatabase,
  productId: number,
  { type, quantity, comment }: MovementFields,
  recorder: Recorder,
) {
  // Another process can use the same database. The transaction takes the write lock
  // first, so neither the Stock nor the Unit can change between the check and the insert.
  const movement = db.transaction(
    (tx) => {
      const { unit, stock } = getProduct(tx, productId);
      const thousandths = toThousandths(quantity, unit);
      if (type === "write-off" && quantity > stock) {
        throw new HttpError(409, "INSUFFICIENT_STOCK", `Only ${stock} ${unit} is available`);
      }
      return tx
        .insert(movements)
        .values({
          productId,
          type,
          thousandths,
          comment,
          recordedAt: new Date(),
          recordedBy: recorder.id,
        })
        .returning()
        .get();
    },
    { behavior: "immediate" },
  );
  return toResponse(movement, recorder);
}

/** Reads one page of a Product's Movements, newest first. */
export function readHistory(
  db: AppDatabase,
  productId: number,
  { limit, before }: HistoryPage,
) {
  requireProduct(db, productId);
  const recorders = employeeNames(db);
  const rows = db
    .select({
      movement: getTableColumns(movements),
      recorder: { id: recorders.id, username: recorders.username },
    })
    .from(movements)
    .innerJoin(recorders, eq(movements.recordedBy, recorders.id))
    .where(
      and(
        eq(movements.productId, productId),
        before === undefined ? undefined : lt(movements.id, before),
      ),
    )
    .orderBy(desc(movements.id))
    // One more than the page holds shows whether there is a next page.
    .limit(limit + 1)
    .all();
  const page = rows.slice(0, limit).map((row) => toResponse(row.movement, row.recorder));
  return {
    movements: page,
    nextBefore: rows.length > limit ? page[page.length - 1].id : null,
  };
}

function toResponse(movement: typeof movements.$inferSelect, { id, username }: Recorder) {
  return {
    id: movement.id,
    type: movement.type,
    quantity: fromThousandths(movement.thousandths),
    comment: movement.comment,
    recordedAt: movement.recordedAt,
    recordedBy: { id, username },
  };
}
