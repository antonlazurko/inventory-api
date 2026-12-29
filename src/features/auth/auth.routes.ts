import express, { Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { currentEmployee } from "./authentication.js";
import { registerEmployee } from "./registration.js";
import { logIn } from "./sessions.js";
import { parseCredentials } from "./validation.js";

/** Endpoints that must work without authentication. */
export function publicAuthRoutes(db: AppDatabase): Router {
  const router = Router();

  router.post("/auth/register", express.json(), async (req, res) => {
    const credentials = parseCredentials(req.body);
    res.status(201).json(await registerEmployee(db, credentials));
  });

  router.post("/auth/login", express.json(), async (req, res) => {
    const credentials = parseCredentials(req.body);
    res.json(await logIn(db, credentials));
  });

  return router;
}

/** Endpoints that must be mounted after the authentication check. */
export function protectedAuthRoutes(): Router {
  const router = Router();

  router.get("/auth/me", (_req, res) => {
    res.json(currentEmployee(res));
  });

  return router;
}
