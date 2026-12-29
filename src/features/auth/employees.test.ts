import type { Express } from "express";
import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";
import { changeRole } from "./index.js";

const password = "correct horse battery";

async function register(app: Express, username: string): Promise<void> {
  const response = await request(app).post("/auth/register").send({ username, password });
  expect(response.status).toBe(201);
}

async function logIn(app: Express, username: string): Promise<string> {
  const response = await request(app).post("/auth/login").send({ username, password });
  expect(response.status).toBe(200);
  return response.body.token;
}

function get(app: Express, path: string, token: string) {
  return request(app).get(path).set("Authorization", `Bearer ${token}`);
}

function confirm(app: Express, id: number | string, token: string) {
  return request(app).post(`/employees/${id}/confirm`).set("Authorization", `Bearer ${token}`);
}

function withdraw(app: Express, id: number | string, token: string) {
  return request(app).delete(`/employees/${id}/confirm`).set("Authorization", `Bearer ${token}`);
}

/** An app with the Admin olena (id 1) and the unconfirmed Staff taras (2) and bohdan (3). */
async function appWithEmployees() {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  await register(app, "olena");
  await register(app, "taras");
  await register(app, "bohdan");
  changeRole(db, "olena", "admin");
  return { db, app, adminToken: await logIn(app, "olena") };
}

test("lists all Employees ordered by username", async () => {
  const { app, adminToken } = await appWithEmployees();

  const response = await get(app, "/employees", adminToken);

  expect(response.status).toBe(200);
  const unconfirmed = { role: "staff", confirmed: false, confirmedAt: null, confirmedBy: null };
  expect(response.body).toEqual([
    { id: 3, username: "bohdan", ...unconfirmed },
    {
      id: 1,
      username: "olena",
      role: "admin",
      confirmed: true,
      confirmedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
      confirmedBy: null,
    },
    { id: 2, username: "taras", ...unconfirmed },
  ]);
});

test("filters the list by confirmation", async () => {
  const { app, adminToken } = await appWithEmployees();
  const usernames = async (path: string) => {
    const response = await get(app, path, adminToken);
    expect(response.status).toBe(200);
    return response.body.map((employee: { username: string }) => employee.username);
  };

  expect(await usernames("/employees?confirmed=true")).toEqual(["olena"]);
  expect(await usernames("/employees?confirmed=false")).toEqual(["bohdan", "taras"]);
});

test("rejects any other value of the filter", async () => {
  const { app, adminToken } = await appWithEmployees();

  for (const query of [
    "confirmed=yes",
    "confirmed=",
    "confirmed=TRUE",
    "confirmed=true&confirmed=false",
  ]) {
    const response = await get(app, `/employees?${query}`, adminToken);

    expect(response.status, query).toBe(400);
    expect(response.body, query).toEqual({
      error: { code: "VALIDATION_ERROR", message: 'confirmed must be "true" or "false"' },
    });
  }
});

test.each([
  ["get", "/employees"],
  ["post", "/employees/3/confirm"],
  ["delete", "/employees/3/confirm"],
] as const)("allows only Admins to %s %s", async (method, path) => {
  const { db, app, adminToken } = await appWithEmployees();
  const token = await logIn(app, "taras");
  const send = () => request(app)[method](path).set("Authorization", `Bearer ${token}`);

  const unconfirmed = await send();
  expect(unconfirmed.status).toBe(403);
  expect(unconfirmed.body.error.code).toBe("NOT_CONFIRMED");

  // An Admin who becomes Staff again stays Confirmed.
  changeRole(db, "taras", "admin");
  changeRole(db, "taras", "staff");
  const staff = await send();
  expect(staff.status).toBe(403);
  expect(staff.body).toEqual({
    error: { code: "FORBIDDEN", message: "Only an Admin can do this" },
  });

  const waiting = await get(app, "/employees?confirmed=false", adminToken);
  expect(waiting.body).toMatchObject([{ username: "bohdan" }]);
});

test("confirms an Employee, whose existing session gets access from the next request", async () => {
  const { app, adminToken } = await appWithEmployees();
  const token = await logIn(app, "taras");
  expect((await get(app, "/unknown", token)).status).toBe(403);
  const before = Date.now();

  const response = await confirm(app, 2, adminToken);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: 2,
    username: "taras",
    role: "staff",
    confirmed: true,
    confirmedAt: expect.any(String),
    confirmedBy: { id: 1, username: "olena" },
  });
  const confirmedAt = Date.parse(response.body.confirmedAt);
  expect(confirmedAt).toBeGreaterThanOrEqual(before);
  expect(confirmedAt).toBeLessThanOrEqual(Date.now());
  expect((await get(app, "/unknown", token)).status).toBe(404);
  expect((await get(app, "/employees?confirmed=true", adminToken)).body).toContainEqual(
    response.body,
  );
  expect((await get(app, "/employees?confirmed=false", adminToken)).body).toMatchObject([
    { username: "bohdan" },
  ]);
});

test("keeps the original time and Admin when an Employee is confirmed again", async () => {
  const { db, app, adminToken } = await appWithEmployees();
  changeRole(db, "bohdan", "admin");
  const otherAdminToken = await logIn(app, "bohdan");
  const first = await confirm(app, 2, adminToken);
  // The times have millisecond precision, so make sure a new one would differ.
  await new Promise((resolve) => setTimeout(resolve, 5));

  const second = await confirm(app, 2, otherAdminToken);

  expect(second.status).toBe(200);
  expect(second.body).toEqual(first.body);
});

test("keeps an empty confirming Admin for an Employee confirmed by the server command", async () => {
  const { app, adminToken } = await appWithEmployees();

  const response = await confirm(app, 1, adminToken);

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ id: 1, confirmed: true, confirmedBy: null });
});

test("answers 404 when confirming an unknown id", async () => {
  const { app, adminToken } = await appWithEmployees();

  for (const id of [
    ...["4", "0", "-2", "2.0", "0x2", "99999999999999999999"],
    ...["taras", "2abc", "%20", "%"],
  ]) {
    const response = await confirm(app, id, adminToken);

    expect(response.status, id).toBe(404);
    expect(response.body, id).toEqual({
      error: { code: "EMPLOYEE_NOT_FOUND", message: "Employee does not exist" },
    });
  }
  const waiting = await get(app, "/employees?confirmed=false", adminToken);
  expect(waiting.body).toHaveLength(2);
});

test("withdraws a confirmation, whose existing session loses access from the next request", async () => {
  const { app, adminToken } = await appWithEmployees();
  const token = await logIn(app, "taras");
  await confirm(app, 2, adminToken);
  expect((await get(app, "/unknown", token)).status).toBe(404);

  const response = await withdraw(app, 2, adminToken);

  expect(response.status).toBe(204);
  expect(response.text).toBe("");
  const unknown = await get(app, "/unknown", token);
  expect(unknown.status).toBe(403);
  expect(unknown.body.error.code).toBe("NOT_CONFIRMED");
  expect((await get(app, "/employees", adminToken)).body).toContainEqual({
    id: 2,
    username: "taras",
    role: "staff",
    confirmed: false,
    confirmedAt: null,
    confirmedBy: null,
  });
});

test("refuses to withdraw the confirmation of an Admin, including oneself", async () => {
  const { db, app, adminToken } = await appWithEmployees();
  await confirm(app, 2, adminToken);
  changeRole(db, "taras", "admin");
  const before = await get(app, "/employees", adminToken);

  for (const id of [1, 2]) {
    const response = await withdraw(app, id, adminToken);

    expect(response.status, String(id)).toBe(409);
    expect(response.body, String(id)).toEqual({
      error: {
        code: "ADMIN_ALWAYS_CONFIRMED",
        message: "An Admin is always Confirmed; change their Role first",
      },
    });
  }
  const after = await get(app, "/employees", adminToken);
  expect(after.status).toBe(200);
  expect(after.body).toEqual(before.body);
});

test("answers 404 when withdrawing from an unknown id", async () => {
  const { app, adminToken } = await appWithEmployees();

  for (const id of ["4", "0", "99999999999999999999", "taras", "%"]) {
    const response = await withdraw(app, id, adminToken);

    expect(response.status, id).toBe(404);
    expect(response.body, id).toEqual({
      error: { code: "EMPLOYEE_NOT_FOUND", message: "Employee does not exist" },
    });
  }
});

test("leaves an Employee their account after a withdrawal", async () => {
  const { app, adminToken } = await appWithEmployees();
  await confirm(app, 2, adminToken);
  await withdraw(app, 2, adminToken);

  const token = await logIn(app, "taras");
  const me = await get(app, "/auth/me", token);
  expect(me.status).toBe(200);
  expect(me.body).toEqual({ id: 2, username: "taras", role: "staff", confirmed: false });
  const logout = await request(app).post("/auth/logout").set("Authorization", `Bearer ${token}`);
  expect(logout.status).toBe(204);
  expect((await get(app, "/auth/me", token)).status).toBe(401);
});

test("changes nothing when withdrawing from an unconfirmed Employee", async () => {
  const { app, adminToken } = await appWithEmployees();
  const before = await get(app, "/employees", adminToken);

  const response = await withdraw(app, 2, adminToken);

  expect(response.status).toBe(204);
  expect((await get(app, "/employees", adminToken)).body).toEqual(before.body);
});

test("records the new time and Admin when an Employee is confirmed after a withdrawal", async () => {
  const { db, app, adminToken } = await appWithEmployees();
  changeRole(db, "bohdan", "admin");
  const otherAdminToken = await logIn(app, "bohdan");
  const token = await logIn(app, "taras");
  const first = await confirm(app, 2, adminToken);
  await withdraw(app, 2, adminToken);
  // The times have millisecond precision, so make sure the new one differs.
  await new Promise((resolve) => setTimeout(resolve, 5));

  const second = await confirm(app, 2, otherAdminToken);

  expect(second.status).toBe(200);
  expect(second.body.confirmedBy).toEqual({ id: 3, username: "bohdan" });
  expect(Date.parse(second.body.confirmedAt)).toBeGreaterThan(Date.parse(first.body.confirmedAt));
  expect((await get(app, "/unknown", token)).status).toBe(404);
});
