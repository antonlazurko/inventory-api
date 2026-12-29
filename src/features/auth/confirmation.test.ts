import type { Express } from "express";
import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";

async function logIn(app: Express, username: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ username, password });
  expect(response.status).toBe(200);
  return response.body.token;
}

function get(app: Express, path: string, token: string) {
  return request(app).get(path).set("Authorization", `Bearer ${token}`);
}

test("ignores a confirmation in the registration body", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app)
    .post("/auth/register")
    .send({ username: "olena", password, confirmed: true, confirmedAt: 1 });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({ id: 1, username: "olena", role: "staff" });
  const me = await get(app, "/auth/me", await logIn(app, "olena"));
  expect(me.body.confirmed).toBe(false);
});

test("limits an unconfirmed Employee to their own account and logout", async () => {
  const app = createApp(openDatabase(":memory:"));
  await request(app).post("/auth/register").send({ username: "olena", password });
  const token = await logIn(app, "olena");

  const unknown = await get(app, "/unknown", token);
  expect(unknown.status).toBe(403);
  expect(unknown.body).toEqual({
    error: { code: "NOT_CONFIRMED", message: "An Admin must confirm you first" },
  });

  expect((await get(app, "/auth/me", token)).status).toBe(200);
  const logout = await request(app).post("/auth/logout").set("Authorization", `Bearer ${token}`);
  expect(logout.status).toBe(204);
  expect((await get(app, "/auth/me", token)).status).toBe(401);
});
