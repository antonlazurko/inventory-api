import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { employees } from "./auth.schema.js";

/** Lists Employees ordered by username, optionally only Confirmed or unconfirmed ones. */
export function listEmployees(db: AppDatabase, confirmed?: boolean) {
  const matchesFilter = confirmed ? isNotNull : isNull;
  return selectEmployees(db)
    .where(confirmed === undefined ? undefined : matchesFilter(employees.confirmedAt))
    .orderBy(employees.username)
    .all()
    .map(withConfirmed);
}

/**
 * Confirms an Employee on behalf of an Admin. It applies from the Employee's next request.
 * An Employee who is already Confirmed keeps the original time and Admin.
 */
export function confirmEmployee(db: AppDatabase, id: number, adminId: number) {
  db.update(employees)
    .set({ confirmedAt: new Date(), confirmedBy: adminId })
    .where(and(eq(employees.id, id), isNull(employees.confirmedAt)))
    .run();
  const employee = selectEmployees(db).where(eq(employees.id, id)).get();
  if (!employee) {
    throw employeeNotFound();
  }
  return withConfirmed(employee);
}

export function employeeNotFound(): HttpError {
  return new HttpError(404, "EMPLOYEE_NOT_FOUND", "Employee does not exist");
}

function selectEmployees(db: AppDatabase) {
  const confirmingAdmins = alias(employees, "confirming_admins");
  return db
    .select({
      id: employees.id,
      username: employees.username,
      role: employees.role,
      confirmedAt: employees.confirmedAt,
      confirmedBy: { id: confirmingAdmins.id, username: confirmingAdmins.username },
    })
    .from(employees)
    .leftJoin(confirmingAdmins, eq(employees.confirmedBy, confirmingAdmins.id));
}

function withConfirmed<Row extends { confirmedAt: Date | null }>(row: Row) {
  return { ...row, confirmed: row.confirmedAt !== null };
}
