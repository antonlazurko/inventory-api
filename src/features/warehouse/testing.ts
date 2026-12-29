import type { Express } from "express";
import request from "supertest";
import { expect } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";
import { changeRole } from "../auth/index.js";

const password = "correct horse battery";

type Method = "get" | "post" | "patch" | "delete";

/** Sends requests on behalf of one Employee, or anonymously without a token. */
export function client(app: Express, token?: string) {
  const send = (method: Method, path: string) => {
    const pending = request(app)[method](path);
    return token ? pending.set("Authorization", `Bearer ${token}`) : pending;
  };
  return {
    get: (path: string) => send("get", path),
    post: (path: string, body?: object) => send("post", path).send(body),
    patch: (path: string, body?: object) => send("patch", path).send(body),
  };
}

export type Client = ReturnType<typeof client>;

async function register(app: Express, username: string): Promise<void> {
  const response = await request(app).post("/auth/register").send({ username, password });
  expect(response.status).toBe(201);
}

async function logIn(app: Express, username: string): Promise<Client> {
  const response = await request(app).post("/auth/login").send({ username, password });
  expect(response.status).toBe(200);
  return client(app, response.body.token);
}

/** An app with the Admin olena (id 1) and the Confirmed Staff taras (id 2). */
export async function openWarehouse() {
  const db = openDatabase(":memory:");
  const app = createApp(db);
  await register(app, "olena");
  await register(app, "taras");
  changeRole(db, "olena", "admin");
  const [admin, staff] = await Promise.all([logIn(app, "olena"), logIn(app, "taras")]);
  expect((await admin.post("/employees/2/confirm")).status).toBe(200);
  return { app, admin, staff };
}

/** Checks that anonymous and unconfirmed callers are turned away by an endpoint. */
export async function expectConfirmedOnly(
  app: Express,
  send: (caller: Client) => ReturnType<Client["get"]>,
): Promise<void> {
  const anonymous = await send(client(app));
  expect(anonymous.status).toBe(401);
  expect(anonymous.body.error.code).toBe("UNAUTHENTICATED");

  await register(app, "bohdan");
  const unconfirmed = await send(await logIn(app, "bohdan"));
  expect(unconfirmed.status).toBe(403);
  expect(unconfirmed.body.error.code).toBe("NOT_CONFIRMED");
}
