import express, { type Express } from "express";
import { publicAuthRoutes } from "./features/auth/index.js";
import { healthRoutes } from "./features/health/index.js";
import type { AppDatabase } from "./shared/db/database.js";
import { errorHandler, notFoundHandler } from "./shared/http/errors.js";

export function createApp(db: AppDatabase): Express {
  const app = express();

  app.use(healthRoutes(db));
  app.use(publicAuthRoutes(db));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
