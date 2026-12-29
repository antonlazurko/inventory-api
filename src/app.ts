import express, { type Express } from "express";
import {
  accountRoutes,
  employeeRoutes,
  publicAuthRoutes,
  requireAuthentication,
  requireConfirmation,
} from "./features/auth/index.js";
import { healthRoutes } from "./features/health/index.js";
import { warehouseRoutes } from "./features/warehouse/index.js";
import type { AppDatabase } from "./shared/db/database.js";
import { errorHandler, notFoundHandler } from "./shared/http/errors.js";

export function createApp(db: AppDatabase): Express {
  const app = express();

  // Public: only routes that must work without authentication.
  app.use(healthRoutes(db));
  app.use(publicAuthRoutes(db));

  // Authenticated: only routes that an unconfirmed Employee may use.
  app.use(requireAuthentication(db));
  app.use(accountRoutes(db));

  // Confirmed: everything else, including any new routes.
  app.use(requireConfirmation);
  app.use(employeeRoutes(db));
  app.use(warehouseRoutes(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
