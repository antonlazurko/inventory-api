import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { getProduct } from "./products.js";
import { fromThousandths, toThousandths } from "./quantity.js";
import type { MovementFields } from "./validation.js";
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
