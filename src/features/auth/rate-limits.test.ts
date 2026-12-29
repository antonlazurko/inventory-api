import type { Express } from "express";
import request from "supertest";
import { afterEach, expect, test, vi } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";
const rateLimited = {
  error: { code: "RATE_LIMITED", message: "Too many requests, try again later" },
};

// Each test hashes many passwords, which is slow when other test files run in parallel.
vi.setConfig({ testTimeout: 20_000 });

afterEach(() => {
  vi.useRealTimers();
});

function newApp() {
  return createApp(openDatabase(":memory:"));
}

/** Only the date is controlled: HTTP requests need real timers. */
function startClockAt(now: string) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
}

function register(app: Express, username: string) {
  return request(app).post("/auth/register").send({ username, password });
}

function logIn(app: Express, attemptedPassword = password) {
  return request(app).post("/auth/login").send({ username: "olena", password: attemptedPassword });
}

async function failLogins(app: Express, count: number) {
  for (let i = 0; i < count; i++) {
    expect((await logIn(app, "wrong horse battery")).status).toBe(401);
  }
}

test("rejects every login after 10 failed ones until 15 minutes have passed", async () => {
  startClockAt("2026-01-01T08:00:00.000Z");
  const app = newApp();
  await register(app, "olena");
  await failLogins(app, 10);

  vi.setSystemTime("2026-01-01T08:14:59.999Z");
  const response = await logIn(app);
  expect(response.status).toBe(429);
  expect(response.body).toEqual(rateLimited);

  vi.setSystemTime("2026-01-01T08:15:00.000Z");
  expect((await logIn(app)).status).toBe(200);
});

test("does not count successful logins toward the limit", async () => {
  const app = newApp();
  await register(app, "olena");
  await failLogins(app, 9);

  for (let i = 0; i < 2; i++) {
    expect((await logIn(app)).status).toBe(200);
  }

  await failLogins(app, 1);
  expect((await logIn(app)).status).toBe(429);
});

test("does not count malformed login requests toward the limit", async () => {
  const app = newApp();
  await register(app, "olena");

  for (let i = 0; i < 11; i++) {
    expect((await logIn(app, "short")).status).toBe(400);
  }

  expect((await logIn(app)).status).toBe(200);
});

test("rejects registrations after 5 requests until an hour has passed", async () => {
  startClockAt("2026-01-01T08:00:00.000Z");
  const app = newApp();
  // Rejected registrations count too.
  for (const [username, status] of [
    ["olena", 201],
    ["olena", 409],
    ["a", 400],
    ["taras", 201],
    ["ivan", 201],
  ] as const) {
    expect((await register(app, username)).status).toBe(status);
  }

  vi.setSystemTime("2026-01-01T08:59:59.999Z");
  const response = await register(app, "maria");
  expect(response.status).toBe(429);
  expect(response.body).toEqual(rateLimited);

  vi.setSystemTime("2026-01-01T09:00:00.000Z");
  expect((await register(app, "maria")).status).toBe(201);
});
