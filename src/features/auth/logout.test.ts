import type { Express } from "express";
import request from "supertest";
import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";
const unauthenticated = {
  error: { code: "UNAUTHENTICATED", message: "Authentication is required" },
};

afterEach(() => {
  vi.useRealTimers();
});

async function appWithOlena() {
  const app = createApp(openDatabase(":memory:"));
  await request(app).post("/auth/register").send({ username: "olena", password });
  return app;
}

async function logIn(app: Express) {
  const response = await request(app).post("/auth/login").send({ username: "olena", password });
  expect(response.status).toBe(200);
  return response.body.token as string;
}

function getMe(app: Express, token: string) {
  return request(app).get("/auth/me").set("Authorization", `Bearer ${token}`);
}

function logOut(app: Express, token: string) {
  return request(app).post("/auth/logout").set("Authorization", `Bearer ${token}`);
}

test("logs out and rejects the token from then on", async () => {
  const app = await appWithOlena();
  const token = await logIn(app);

  const response = await logOut(app, token);

  expect(response.status).toBe(204);
  for (const later of [await getMe(app, token), await logOut(app, token)]) {
    expect(later.status).toBe(401);
    expect(later.body).toEqual(unauthenticated);
  }
});

test("keeps the Employee's other sessions active after logout", async () => {
  const app = await appWithOlena();
  const first = await logIn(app);
  const second = await logIn(app);

  expect((await logOut(app, first)).status).toBe(204);

  expect((await getMe(app, second)).status).toBe(200);
});

test("rejects a logout without a token", async () => {
  const app = await appWithOlena();

  const response = await request(app).post("/auth/logout");

  expect(response.status).toBe(401);
  expect(response.body).toEqual(unauthenticated);
});

test("deletes only expired sessions at a successful login", async () => {
  // Only the date is controlled: HTTP requests need real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T08:00:00.000Z") });
  const app = await appWithOlena();
  const expired = await logIn(app);
  vi.setSystemTime("2026-01-01T08:00:00.001Z");
  const active = await logIn(app);

  vi.setSystemTime("2026-01-01T20:00:00.000Z");
  await request(app)
    .post("/auth/login")
    .send({ username: "olena", password: "wrong horse battery" })
    .expect(401);

  // With the clock turned back, an expired session works again unless it was deleted.
  vi.setSystemTime("2026-01-01T19:00:00.000Z");
  expect((await getMe(app, expired)).status).toBe(200);

  vi.setSystemTime("2026-01-01T20:00:00.000Z");
  await logIn(app);

  vi.setSystemTime("2026-01-01T19:00:00.000Z");
  expect((await getMe(app, expired)).status).toBe(401);
  expect((await getMe(app, active)).status).toBe(200);
});
