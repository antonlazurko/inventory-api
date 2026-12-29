import type { RequestHandler } from "express";
import { HttpError } from "../../shared/http/errors.js";
import { currentEmployee } from "./authentication.js";

/**
 * Rejects Employees who are not Confirmed. Must be mounted after the authentication
 * check. Routes mounted after it require a Confirmed Employee.
 */
export const requireConfirmation: RequestHandler = (_req, res, next) => {
  if (!currentEmployee(res).confirmed) {
    throw new HttpError(403, "NOT_CONFIRMED", "An Admin must confirm you first");
  }
  next();
};
