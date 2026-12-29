import { type AnySQLiteColumn, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always lowercase, so uniqueness ignores letter case. */
  username: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text({ enum: ["admin", "staff"] }).notNull().default("staff"),
  /** The Employee is Confirmed exactly when this is set. */
  confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
  /** The Admin who confirmed. Empty if the server command or a migration did. */
  confirmedBy: integer("confirmed_by").references((): AnySQLiteColumn => employees.id),
});

/** For columns of other features that reference an Employee. */
export const employeeId = employees.id;

export const sessions = sqliteTable("sessions", {
  /** The token itself is never stored. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
