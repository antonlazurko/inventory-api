import express, { Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { currentEmployee, currentToken } from "./authentication.js";
import { loginRateLimit, registrationRateLimit } from "./rate-limits.js";
import { registerEmployee } from "./registration.js";
import { logIn, logOut } from "./sessions.js";
import { parseCredentials } from "./validation.js";

/** Endpoints that must work without authentication. */
export function publicAuthRoutes(db: AppDatabase): Router {
  const router = Router();

  router.post("/auth/register", registrationRateLimit(), express.json(), async (req, res) => {
    const credentials = parseCredentials(req.body);
    res.status(201).json(await registerEmployee(db, credentials));
  });

  router.post("/auth/login", loginRateLimit(), express.json(), async (req, res) => {
    const credentials = parseCredentials(req.body);
    res.json(await logIn(db, credentials));
  });

  return router;
}

/**
 * Endpoints that Employees can use before they are Confirmed. Must be mounted after
 * the authentication check and before the confirmation check.
 */
export function accountRoutes(db: AppDatabase): Router {
  const router = Router();

  router.get("/auth/me", (_req, res) => {
    res.json(currentEmployee(res));
  });

  router.post("/auth/logout", (_req, res) => {
    logOut(db, currentToken(res));
    res.status(204).end();
  });

  return router;
}
