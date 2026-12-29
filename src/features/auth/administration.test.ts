import type { Express } from "express";
import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";
import { changeRole, resetPassword } from "./index.js";

const password = "correct horse battery";

async function appWithOlena() {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  const response = await request(app).post("/auth/register").send({ username: "olena", password });
  expect(response.status).toBe(201);
  return { db, app };
}

function logIn(app: Express, password: string) {
  return request(app).post("/auth/login").send({ username: "olena", password });
}

async function newToken(app: Express): Promise<string> {
  const response = await logIn(app, password);
  expect(response.status).toBe(200);
  return response.body.token;
}

function getMe(app: Express, token: string) {
  return request(app).get("/auth/me").set("Authorization", `Bearer ${token}`);
}

test("applies a changed Role to the next request of an existing session", async () => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);

  changeRole(db, "OLENA", "admin");
  expect((await getMe(app, token)).body.role).toBe("admin");

  changeRole(db, "olena", "staff");
  expect((await getMe(app, token)).body.role).toBe("staff");
});

test("confirms a new Admin, who stays Confirmed after becoming Staff again", async () => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);
  const getUnknownRoute = () =>
    request(app).get("/unknown").set("Authorization", `Bearer ${token}`);
  expect((await getUnknownRoute()).status).toBe(403);

  changeRole(db, "olena", "admin");
  expect((await getMe(app, token)).body.confirmed).toBe(true);
  expect((await getUnknownRoute()).status).toBe(404);

  changeRole(db, "olena", "staff");
  expect((await getMe(app, token)).body).toMatchObject({ role: "staff", confirmed: true });
  expect((await getUnknownRoute()).status).toBe(404);
});

test("does not confirm an Employee who is given the Staff Role", async () => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);

  changeRole(db, "olena", "staff");

  expect((await getMe(app, token)).body.confirmed).toBe(false);
});

test("rejects a Role change for an unknown Employee", async () => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);

  expect(() => changeRole(db, "taras", "admin")).toThrow('Employee "taras" does not exist');

  expect((await getMe(app, token)).body.role).toBe("staff");
});

test("rejects an invalid Role", async () => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);

  expect(() => changeRole(db, "olena", "manager")).toThrow(
    'Role must be "admin" or "staff", got "manager"',
  );

  expect((await getMe(app, token)).body.role).toBe("staff");
});

const newPassword = "another horse battery";

test("resets a password and ends all of the Employee's sessions", async () => {
  const { db, app } = await appWithOlena();
  const tokens = [await newToken(app), await newToken(app)];

  await resetPassword(db, "OLENA", newPassword);

  for (const token of tokens) {
    expect((await getMe(app, token)).status).toBe(401);
  }
  expect((await logIn(app, password)).status).toBe(401);
  const response = await logIn(app, newPassword);
  expect(response.status).toBe(200);
  expect((await getMe(app, response.body.token)).status).toBe(200);
});

test("keeps other Employees' sessions and passwords after a reset", async () => {
  const { db, app } = await appWithOlena();
  await request(app).post("/auth/register").send({ username: "taras", password });
  const token = await newToken(app);

  await resetPassword(db, "taras", newPassword);

  expect((await getMe(app, token)).status).toBe(200);
  expect((await logIn(app, password)).status).toBe(200);
});

test("leaves no session from a login with the old password made during a reset", async () => {
  const { db, app } = await appWithOlena();

  const [login] = await Promise.all([
    logIn(app, password),
    resetPassword(db, "olena", newPassword),
  ]);

  // The login may finish before the reset, but its session must not outlive it.
  if (login.status === 200) {
    expect((await getMe(app, login.body.token)).status).toBe(401);
  } else {
    expect(login.status).toBe(401);
  }
});

test.each([
  ["an unknown Employee", "taras", newPassword, 'Employee "taras" does not exist'],
  ["a too short password", "olena", "a".repeat(11), "Password must have 12 to 128 characters"],
  ["a too long password", "olena", "a".repeat(129), "Password must have 12 to 128 characters"],
])("rejects a reset with %s and changes nothing", async (_case, username, reset, message) => {
  const { db, app } = await appWithOlena();
  const token = await newToken(app);

  await expect(resetPassword(db, username, reset)).rejects.toThrow(message);

  expect((await getMe(app, token)).status).toBe(200);
  expect((await logIn(app, password)).status).toBe(200);
});
