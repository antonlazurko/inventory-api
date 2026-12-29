import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "../../shared/db/database.js";
import { employees, sessions } from "./auth.schema.js";
import { hashPassword } from "./password.js";
import { parsePassword } from "./validation.js";

type Role = typeof employees.$inferSelect.role;

/**
 * Changes an Employee's Role. It applies from the Employee's next request.
 * An Admin is always Confirmed, so granting that Role also confirms the Employee,
 * unless they already are. Returning to Staff leaves the confirmation as it is.
 */
export function changeRole(db: AppDatabase, username: string, role: string): void {
  if (!isRole(role)) {
    throw new Error(`Role must be "admin" or "staff", got "${role}"`);
  }
  const { changes } = db
    .update(employees)
    .set({
      role,
      ...(role === "admin" && {
        confirmedAt: sql`coalesce(${employees.confirmedAt}, ${Date.now()})`,
      }),
    })
    .where(eq(employees.username, username.toLowerCase()))
    .run();
  if (changes === 0) {
    throw unknownEmployee(username);
  }
}

/** Replaces an Employee's password and ends all of the Employee's sessions. */
export async function resetPassword(
  db: AppDatabase,
  username: string,
  password: string,
): Promise<void> {
  const passwordHash = await hashPassword(parsePassword(password));
  db.transaction((tx) => {
    const employee = tx
      .update(employees)
      .set({ passwordHash })
      .where(eq(employees.username, username.toLowerCase()))
      .returning({ id: employees.id })
      .get();
    if (!employee) {
      throw unknownEmployee(username);
    }
    tx.delete(sessions).where(eq(sessions.employeeId, employee.id)).run();
  });
}

function isRole(value: string): value is Role {
  return (employees.role.enumValues as string[]).includes(value);
}

function unknownEmployee(username: string): Error {
  return new Error(`Employee "${username}" does not exist`);
}
