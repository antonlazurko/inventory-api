import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "./app.js";
import { openDatabase } from "./shared/db/database.js";

test("answers an unknown route with a JSON 404", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).get("/unknown");

  expect(response.status).toBe(404);
  expect(response.body).toEqual({
    error: { code: "NOT_FOUND", message: "Route not found" },
  });
});
