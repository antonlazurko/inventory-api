import express, { Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { registerEmployee } from "./registration.js";
import { parseRegistration } from "./validation.js";

/** Endpoints that must work without authentication. */
export function publicAuthRoutes(db: AppDatabase): Router {
  const router = Router();

  router.post("/auth/register", express.json(), async (req, res) => {
    const input = parseRegistration(req.body);
    res.status(201).json(await registerEmployee(db, input));
  });

  return router;
}
