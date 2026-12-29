import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const products = sqliteTable("products", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always uppercase, so uniqueness ignores letter case. */
  sku: text().notNull().unique(),
  name: text().notNull(),
  unit: text({ enum: ["pcs", "kg", "l", "m"] }).notNull(),
});

export type Unit = typeof products.$inferSelect.unit;
