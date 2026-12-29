import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

test("reports ok while the database is reachable", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).get("/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("reports an error when the database is unavailable", async () => {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  db.$client.close();

  const response = await request(app).get("/health");

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: "error" });
});
