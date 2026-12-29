import { eq } from "drizzle-orm";
import type { Express } from "express";
import request from "supertest";
import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";
import { employees } from "./auth.schema.js";

const password = "correct horse battery";
const unauthenticated = {
  error: { code: "UNAUTHENTICATED", message: "Authentication is required" },
};

afterEach(() => {
  vi.useRealTimers();
});

async function register(app: Express, username: string) {
  const response = await request(app).post("/auth/register").send({ username, password });
  expect(response.status).toBe(201);
}

async function logIn(app: Express, username: string) {
  const response = await request(app).post("/auth/login").send({ username, password });
  expect(response.status).toBe(200);
  return response.body as { token: string; expiresAt: string };
}

function getMe(app: Express, authorization: string) {
  return request(app).get("/auth/me").set("Authorization", authorization);
}

test("identifies the Employee who owns the token", async () => {
  const app = createApp(openDatabase(":memory:"));
  await register(app, "olena");
  await register(app, "Taras");
  const { token } = await logIn(app, "taras");

  const response = await getMe(app, `Bearer ${token}`);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ id: 2, username: "taras", role: "staff" });
});

test("accepts the Bearer scheme in any letter case", async () => {
  const app = createApp(openDatabase(":memory:"));
  await register(app, "olena");
  const { token } = await logIn(app, "olena");

  expect((await getMe(app, `bearer ${token}`)).status).toBe(200);
});

test("rejects a request without a token", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).get("/auth/me");

  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test.each([
  ["an unknown token", () => "Bearer unknown"],
  ["an empty token", () => "Bearer "],
  ["a token without a scheme", (token: string) => token],
  ["a token with another scheme", (token: string) => `Basic ${token}`],
  ["a token with extra text", (token: string) => `Bearer ${token} extra`],
])("rejects %s", async (_case, authorization) => {
  const app = createApp(openDatabase(":memory:"));
  await register(app, "olena");
  const { token } = await logIn(app, "olena");

  const response = await getMe(app, authorization(token));

  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test("ends a session exactly 12 hours after login, even if it was used", async () => {
  // Only the date is controlled: HTTP requests need real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T08:00:00.000Z") });
  const app = createApp(openDatabase(":memory:"));
  await register(app, "olena");
  const { token, expiresAt } = await logIn(app, "olena");
  expect(expiresAt).toBe("2026-01-01T20:00:00.000Z");

  vi.setSystemTime("2026-01-01T19:59:59.999Z");
  expect((await getMe(app, `Bearer ${token}`)).status).toBe(200);

  vi.setSystemTime("2026-01-01T20:00:00.000Z");
  const response = await getMe(app, `Bearer ${token}`);
  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test("keeps several sessions of one Employee active at once", async () => {
  const app = createApp(openDatabase(":memory:"));
  await register(app, "olena");
  const first = await logIn(app, "olena");
  const second = await logIn(app, "olena");

  expect(second.token).not.toBe(first.token);
  expect((await getMe(app, `Bearer ${first.token}`)).status).toBe(200);
  expect((await getMe(app, `Bearer ${second.token}`)).status).toBe(200);
});

test("applies a changed Role to the next request of an existing session", async () => {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  await register(app, "olena");
  const { token } = await logIn(app, "olena");
  expect((await getMe(app, `Bearer ${token}`)).body.role).toBe("staff");

  // The API cannot change a Role, so the test does it in the database.
  db.update(employees).set({ role: "admin" }).where(eq(employees.username, "olena")).run();

  expect((await getMe(app, `Bearer ${token}`)).body.role).toBe("admin");
});
