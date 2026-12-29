import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import request from "supertest";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";
const passwordHash =
  "scrypt$16384$8$5$YbB2bm/WC5Qv3ImvjymMEw==$bQHe1WfCVUZMBZ6MT5E+8xpRjcyp41nM7r29k2jSYqA=";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "inventory-api-"));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** Creates a database file as the API left it before Employees could be Confirmed. */
function createPreviousDatabase(): string {
  const migrationsFolder = join(folder, "drizzle");
  cpSync(fileURLToPath(new URL("../../../drizzle", import.meta.url)), migrationsFolder, {
    recursive: true,
  });
  const journalPath = join(migrationsFolder, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  const lastPrevious = journal.entries.findIndex(
    (entry: { tag: string }) => entry.tag === "0001_create_sessions",
  );
  journal.entries = journal.entries.slice(0, lastPrevious + 1);
  writeFileSync(journalPath, JSON.stringify(journal));

  const path = join(folder, "inventory.db");
  const sqlite = new Database(path);
  migrate(drizzle(sqlite), { migrationsFolder });
  const insert = sqlite.prepare(
    "INSERT INTO employees (username, password_hash, role) VALUES (?, ?, ?)",
  );
  insert.run("olena", passwordHash, "admin");
  insert.run("taras", passwordHash, "staff");
  sqlite.close();
  return path;
}

test("confirms existing Admins but not existing Staff when the API is upgraded", async () => {
  const db = openDatabase(createPreviousDatabase());
  const app = createApp(db);

  async function getAs(username: string, path: string) {
    const login = await request(app).post("/auth/login").send({ username, password });
    expect(login.status).toBe(200);
    return request(app).get(path).set("Authorization", `Bearer ${login.body.token}`);
  }

  try {
    expect((await getAs("olena", "/auth/me")).body).toEqual({
      id: 1,
      username: "olena",
      role: "admin",
      confirmed: true,
    });
    expect((await getAs("olena", "/unknown")).status).toBe(404);
    expect((await getAs("olena", "/employees")).body).toMatchObject([
      { username: "olena", confirmedAt: expect.any(String), confirmedBy: null },
      { username: "taras", confirmedAt: null, confirmedBy: null },
    ]);

    expect((await getAs("taras", "/auth/me")).body).toEqual({
      id: 2,
      username: "taras",
      role: "staff",
      confirmed: false,
    });
    expect((await getAs("taras", "/unknown")).status).toBe(403);
  } finally {
    db.$client.close();
  }
});
