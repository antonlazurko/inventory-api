import express, { type Express } from "express";
import {
  protectedAuthRoutes,
  publicAuthRoutes,
  requireAuthentication,
} from "./features/auth/index.js";
import { healthRoutes } from "./features/health/index.js";
import type { AppDatabase } from "./shared/db/database.js";
import { errorHandler, notFoundHandler } from "./shared/http/errors.js";

export function createApp(db: AppDatabase): Express {
  const app = express();

  // Public: only routes that must work without authentication.
  app.use(healthRoutes(db));
  app.use(publicAuthRoutes(db));

  // Protected: everything mounted from here on.
  app.use(requireAuthentication(db));
  app.use(protectedAuthRoutes(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
