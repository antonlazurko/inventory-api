import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { employees, sessions } from "./auth.schema.js";
import { hashPassword, verifyPassword } from "./password.js";
import type { Credentials } from "./validation.js";

const sessionDurationMs = 12 * 60 * 60 * 1000;

/**
 * Starts a session. This is the only time its token is available.
 * Also deletes all expired sessions, so they do not pile up in the database.
 */
export async function logIn(
  db: AppDatabase,
  { username, password }: Credentials,
): Promise<{ token: string; expiresAt: Date }> {
  const employee = db
    .select({ id: employees.id, passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.username, username))
    .get();
  if (!employee) {
    // Takes as long as a wrong password, so timing does not reveal usernames.
    await hashPassword(password);
    throw invalidCredentials();
  }
  if (!(await verifyPassword(password, employee.passwordHash))) {
    throw invalidCredentials();
  }

  db.delete(sessions).where(lte(sessions.expiresAt, new Date())).run();

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionDurationMs);
  // The password may have been reset, even by another process, while it was being
  // verified. A session started now would survive the reset, so check again.
  db.transaction(
    (tx) => {
      const employeeWithSamePassword = tx
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(
            eq(employees.id, employee.id),
            eq(employees.passwordHash, employee.passwordHash),
          ),
        )
        .get();
      if (!employeeWithSamePassword) {
        throw invalidCredentials();
      }
      tx.insert(sessions)
        .values({ tokenHash: hashToken(token), employeeId: employee.id, expiresAt })
        .run();
    },
    { behavior: "immediate" },
  );
  return { token, expiresAt };
}

/** Ends the session the token belongs to. The Employee's other sessions stay active. */
export function logOut(db: AppDatabase, token: string): void {
  db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token))).run();
}

export type CurrentEmployee = Pick<
  typeof employees.$inferSelect,
  "id" | "username" | "role"
> & { confirmed: boolean };

/** Finds the Employee whose active session the token belongs to. */
export function findSessionEmployee(
  db: AppDatabase,
  token: string,
): CurrentEmployee | undefined {
  const row = db
    .select({
      id: employees.id,
      username: employees.username,
      role: employees.role,
      confirmedAt: employees.confirmedAt,
    })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .get();
  if (!row) {
    return undefined;
  }
  const { confirmedAt, ...employee } = row;
  return { ...employee, confirmed: confirmedAt !== null };
}

/** A fast hash is enough because tokens, unlike passwords, cannot be guessed. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function invalidCredentials(): HttpError {
  return new HttpError(
    401,
    "INVALID_CREDENTIALS",
    "Username or password is incorrect",
  );
}
