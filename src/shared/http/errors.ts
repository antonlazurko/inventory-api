import type { ErrorRequestHandler, RequestHandler, Response } from "express";

/** Thrown by a handler to answer the request with a specific error. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The error for a request whose field or parameter breaks a rule, which `message` names. */
export function validationError(message: string): HttpError {
  return new HttpError(400, "VALIDATION_ERROR", message);
}

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
): void {
  res.status(status).json({ error: { code, message } });
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, "NOT_FOUND", "Route not found");
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    console.error(error);
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  if (isBodyReadError(error)) {
    sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Request body could not be read as JSON",
    );
    return;
  }
  console.error(error);
  sendError(res, 500, "INTERNAL_ERROR", "Internal server error");
};

/**
 * Recognizes a body that `express.json()` refused because of the client, such
 * as malformed JSON. It marks those errors with a `type` and a 4xx status.
 */
function isBodyReadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "type" in error &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}
