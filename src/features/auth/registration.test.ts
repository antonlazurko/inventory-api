import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../../app.js";
import { openDatabase } from "../../shared/db/database.js";

const password = "correct horse battery";

function newApp() {
  return createApp(openDatabase(":memory:"));
}

test("registers an Employee as Staff without returning a token or password hash", async () => {
  const response = await request(newApp())
    .post("/auth/register")
    .send({ username: "olena", password });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    username: "olena",
    role: "staff",
  });
});

test("stores and returns the username in lowercase", async () => {
  const response = await request(newApp())
    .post("/auth/register")
    .send({ username: "Olena.K_1-A", password });

  expect(response.status).toBe(201);
  expect(response.body.username).toBe("olena.k_1-a");
});

test("rejects a username already registered in another letter case", async () => {
  const app = newApp();
  await request(app).post("/auth/register").send({ username: "olena", password });

  const response = await request(app)
    .post("/auth/register")
    .send({ username: "OLENA", password });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: { code: "USERNAME_TAKEN", message: "Username is already taken" },
  });
});

test.each([
  ["a 3-character username", { username: "abc", password }],
  ["a 32-character username", { username: "a".repeat(32), password }],
  ["a 12-character password", { username: "olena", password: "a".repeat(12) }],
  ["a 128-character password", { username: "olena", password: "a".repeat(128) }],
  ["a 128-emoji password", { username: "olena", password: "🔑".repeat(128) }],
])("accepts %s", async (_case, body) => {
  const response = await request(newApp()).post("/auth/register").send(body);

  expect(response.status).toBe(201);
});

const usernameMessage =
  "Username must have 3 to 32 characters: Latin letters, digits, '.', '_' or '-'";
const passwordMessage = "Password must have 12 to 128 characters";

test.each([
  ["a missing username", { password }, usernameMessage],
  ["a username that is not a string", { username: 12345, password }, usernameMessage],
  ["a 2-character username", { username: "ab", password }, usernameMessage],
  ["a 33-character username", { username: "a".repeat(33), password }, usernameMessage],
  ["a username with a space", { username: "olena k", password }, usernameMessage],
  ["a username ending with a newline", { username: "olena\n", password }, usernameMessage],
  ["a non-Latin username", { username: "олена", password }, usernameMessage],
  ["a missing password", { username: "olena" }, passwordMessage],
  ["a password that is not a string", { username: "olena", password: 123456789012 }, passwordMessage],
  ["an 11-character password", { username: "olena", password: "a".repeat(11) }, passwordMessage],
  ["an 11-emoji password", { username: "olena", password: "🔑".repeat(11) }, passwordMessage],
  ["a 129-character password", { username: "olena", password: "a".repeat(129) }, passwordMessage],
])("rejects %s", async (_case, body, message) => {
  const response = await request(newApp()).post("/auth/register").send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: { code: "VALIDATION_ERROR", message } });
});

test("rejects a request without a body", async () => {
  const response = await request(newApp()).post("/auth/register");

  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe("VALIDATION_ERROR");
});

test("rejects malformed JSON", async () => {
  const response = await request(newApp())
    .post("/auth/register")
    .set("Content-Type", "application/json")
    .send('{"username":');

  expect(response.status).toBe(400);
  expect(response.body).toEqual({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request body could not be read as JSON",
    },
  });
});

test("ignores a role in the request body", async () => {
  const response = await request(newApp())
    .post("/auth/register")
    .send({ username: "olena", password, role: "admin" });

  expect(response.status).toBe(201);
  expect(response.body.role).toBe("staff");
});
