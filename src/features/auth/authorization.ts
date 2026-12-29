import type { RequestHandler } from "express";
import { HttpError } from "../../shared/http/errors.js";
import { currentEmployee } from "./authentication.js";

/** Rejects Employees who are not Admins. Must run after the confirmation check. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (currentEmployee(res).role !== "admin") {
    throw new HttpError(403, "FORBIDDEN", "Only an Admin can do this");
  }
  next();
};
