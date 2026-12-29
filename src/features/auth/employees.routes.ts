import { type ErrorRequestHandler, Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { currentEmployee } from "./authentication.js";
import { requireAdmin } from "./authorization.js";
import {
  confirmEmployee,
  employeeNotFound,
  listEmployees,
  withdrawConfirmation,
} from "./employees.js";
import { parseConfirmedFilter } from "./validation.js";

/** Endpoints for Admins to manage Employees. Must be mounted after the confirmation check. */
export function employeeRoutes(db: AppDatabase): Router {
  const router = Router();

  router.use("/employees", requireAdmin);

  router.get("/employees", (req, res) => {
    res.json(listEmployees(db, parseConfirmedFilter(req.query.confirmed)));
  });

  router.post("/employees/:id/confirm", (req, res) => {
    res.json(confirmEmployee(db, parseEmployeeId(req.params.id), currentEmployee(res).id));
  });

  router.delete("/employees/:id/confirm", (req, res) => {
    withdrawConfirmation(db, parseEmployeeId(req.params.id));
    res.status(204).end();
  });

  router.use("/employees", rejectUndecodableId);

  return router;
}

/** Express cannot decode an id such as `%`, so it fails before the handler runs. */
const rejectUndecodableId: ErrorRequestHandler = (error, _req, _res, next) => {
  next(error instanceof URIError ? employeeNotFound() : error);
};

/** Only plain decimal ids can exist, so anything else is an unknown Employee. */
function parseEmployeeId(id: string): number {
  if (!/^[1-9]\d*$/.test(id)) {
    throw employeeNotFound();
  }
  return Number(id);
}
