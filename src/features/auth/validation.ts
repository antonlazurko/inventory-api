import { HttpError } from "../../shared/http/errors.js";

export interface Credentials {
  /** Always lowercase. */
  username: string;
  password: string;
}

/** Checks an untrusted registration or login body and ignores any other fields in it. */
export function parseCredentials(body: unknown): Credentials {
  const { username, password } = (body ?? {}) as Record<string, unknown>;

  if (typeof username !== "string" || !/^[A-Za-z0-9._-]{3,32}$/.test(username)) {
    throw validationError(
      "Username must have 3 to 32 characters: Latin letters, digits, '.', '_' or '-'",
    );
  }
  if (typeof password !== "string" || !/^.{12,128}$/su.test(password)) {
    throw validationError("Password must have 12 to 128 characters");
  }
  return { username: username.toLowerCase(), password };
}

function validationError(message: string): HttpError {
  return new HttpError(400, "VALIDATION_ERROR", message);
}
