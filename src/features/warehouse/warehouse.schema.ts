import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { employeeId } from "../auth/index.js";

export const products = sqliteTable("products", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always uppercase, so uniqueness ignores letter case. */
  sku: text().notNull().unique(),
  name: text().notNull(),
  unit: text({ enum: ["pcs", "kg", "l", "m"] }).notNull(),
});

export type Unit = typeof products.$inferSelect.unit;

/** Movements are only ever added, never changed or deleted. */
export const movements = sqliteTable(
  "movements",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text({ enum: ["receipt", "write-off"] }).notNull(),
    /** Always positive. Whole thousandths of the Product's Unit, so that sums are exact. */
    thousandths: integer().notNull(),
    comment: text(),
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
    recordedBy: integer("recorded_by")
      .notNull()
      .references(() => employeeId),
  },
  (table) => [index("movements_product_id_id_index").on(table.productId, table.id)],
);

export type MovementType = typeof movements.$inferSelect.type;
