import type { ErrorRequestHandler } from "express";
import type { HttpError } from "./errors.js";

/** Reads a plain decimal number from a URL. Returns nothing if it is anything else. */
export function parsePositiveInteger(value: unknown): number | undefined {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : undefined;
}

/** Reads an id from a path. Only plain decimal ids can exist, so anything else is not found. */
export function parseId(value: unknown, notFound: () => HttpError): number {
  const id = parsePositiveInteger(value);
  if (id === undefined) {
    throw notFound();
  }
  return id;
}

/** Express cannot decode an id such as `%`, so it fails before the handler runs. */
export function rejectUndecodableId(notFound: () => HttpError): ErrorRequestHandler {
  return (error, _req, _res, next) => {
    next(error instanceof URIError ? notFound() : error);
  };
}
