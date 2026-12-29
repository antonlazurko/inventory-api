import express from "express";
import request from "supertest";
import { expect, test, vi } from "vitest";
import { errorHandler } from "./errors.js";

test("answers an unexpected failure with a JSON 500 that hides the cause", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const failure = new Error("secret detail");
  const app = express();
  app.get("/fails", () => {
    throw failure;
  });
  app.use(errorHandler);

  const response = await request(app).get("/fails");

  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
  expect(log).toHaveBeenCalledWith(failure);
  log.mockRestore();
});
