import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { HttpError } from "../../shared/http/errors.js";

const minuteMs = 60 * 1000;

/**
 * Limits failed logins per IP address: only those rejected for wrong credentials
 * count. Each call creates its own counters.
 */
export function loginRateLimit(): RequestHandler {
  return rateLimit({
    windowMs: 15 * minuteMs,
    limit: 10,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    standardHeaders: false,
    legacyHeaders: false,
    handler: rejectRequest,
  });
}

/** Limits registration requests per IP address. Each call creates its own counters. */
export function registrationRateLimit(): RequestHandler {
  return rateLimit({
    windowMs: 60 * minuteMs,
    limit: 5,
    standardHeaders: false,
    legacyHeaders: false,
    handler: rejectRequest,
  });
}

const rejectRequest: RequestHandler = (_req, _res, next) => {
  next(new HttpError(429, "RATE_LIMITED", "Too many requests, try again later"));
};
