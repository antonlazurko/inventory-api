import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "./app.js";
import { changeRole } from "./features/auth/index.js";
import { openDatabase } from "./shared/db/database.js";

test("rejects an anonymous request to an unknown route like any protected one", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).get("/unknown");

  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: { code: "UNAUTHENTICATED", message: "Authentication is required" },
  });
});

test("answers a Confirmed Employee's request to an unknown route with a JSON 404", async () => {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  const credentials = { username: "olena", password: "correct horse battery" };
  await request(app).post("/auth/register").send(credentials);
  changeRole(db, "olena", "admin");
  const login = await request(app).post("/auth/login").send(credentials);

  const response = await request(app)
    .get("/unknown")
    .set("Authorization", `Bearer ${login.body.token}`);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
});
