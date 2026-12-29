import { Router } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { parseId, rejectUndecodableId } from "../../shared/http/ids.js";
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
    res.json(confirmEmployee(db, parseId(req.params.id, employeeNotFound), currentEmployee(res).id));
  });

  router.delete("/employees/:id/confirm", (req, res) => {
    withdrawConfirmation(db, parseId(req.params.id, employeeNotFound));
    res.status(204).end();
  });

  router.use("/employees", rejectUndecodableId(employeeNotFound));

  return router;
}
