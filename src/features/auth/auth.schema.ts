import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always lowercase, so uniqueness ignores letter case. */
  username: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text({ enum: ["admin", "staff"] }).notNull().default("staff"),
});

export const sessions = sqliteTable("sessions", {
  /** The token itself is never stored. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
