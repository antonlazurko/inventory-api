import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

// Resolves to the project root from both src/shared/db and dist/shared/db.
const migrationsFolder = fileURLToPath(
  new URL("../../../drizzle", import.meta.url),
);

/** Opens the SQLite database at `path` and applies pending migrations. */
export function openDatabase(path: string) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = drizzle(new Database(path));
  migrate(db, { migrationsFolder });
  return db;
}

export type AppDatabase = ReturnType<typeof openDatabase>;
