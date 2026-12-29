import type { RequestHandler, Response } from "express";
import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { findSessionEmployee, type CurrentEmployee } from "./sessions.js";

/** Rejects requests without an active session. Routes mounted after it are protected. */
export function requireAuthentication(db: AppDatabase): RequestHandler {
  return (req, res, next) => {
    const token = /^Bearer +(\S+)$/i.exec(req.get("Authorization") ?? "")?.[1];
    const employee = token && findSessionEmployee(db, token);
    if (!employee) {
      throw new HttpError(401, "UNAUTHENTICATED", "Authentication is required");
    }
    res.locals.employee = employee;
    res.locals.token = token;
    next();
  };
}

/** Returns the Employee making the request. Works only in protected routes. */
export function currentEmployee(res: Response): CurrentEmployee {
  const employee = res.locals.employee as CurrentEmployee | undefined;
  if (!employee) {
    throw new Error("currentEmployee() was called in a public route");
  }
  return employee;
}

/** Returns the token the request was made with. Works only in protected routes. */
export function currentToken(res: Response): string {
  const token = res.locals.token as string | undefined;
  if (!token) {
    throw new Error("currentToken() was called in a public route");
  }
  return token;
}
