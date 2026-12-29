import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";

async function appWithOlena() {
  const app = createApp(openDatabase(":memory:"));
  await request(app).post("/auth/register").send({ username: "olena", password });
  return app;
}

test.each(["olena", "OLENA"])("logs in as %s with a token and its expiry", async (username) => {
  const app = await appWithOlena();

  const response = await request(app).post("/auth/login").send({ username, password });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    token: expect.any(String),
    expiresAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
  });
});

test.each([
  ["an unknown username", { username: "taras", password }],
  ["a wrong password", { username: "olena", password: "wrong horse battery" }],
])("rejects %s without saying which field was wrong", async (_case, body) => {
  const app = await appWithOlena();

  const response = await request(app).post("/auth/login").send(body);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({
    error: {
      code: "INVALID_CREDENTIALS",
      message: "Username or password is incorrect",
    },
  });
});

test.each([
  ["a missing username", { password }],
  ["a malformed username", { username: "olena k", password }],
  ["a missing password", { username: "olena" }],
  ["a password that is not a string", { username: "olena", password: 123456789012 }],
])("rejects a login with %s", async (_case, body) => {
  const app = await appWithOlena();

  const response = await request(app).post("/auth/login").send(body);

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
});

test("rejects a login with malformed JSON", async () => {
  const app = await appWithOlena();

  const response = await request(app)
    .post("/auth/login")
    .set("Content-Type", "application/json")
    .send('{"username":');

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
});
