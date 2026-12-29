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

/**
 * Withdraws a Staff member's confirmation. It applies from the Employee's next request.
 * Does nothing if the Employee is not Confirmed.
 */
export function withdrawConfirmation(db: AppDatabase, id: number): void {
  // `employee:set-role` runs in another process. The transaction takes the write lock
  // first, so the Employee cannot become an Admin between the check and the update.
  db.transaction(
    (tx) => {
      const employee = tx
        .select({ role: employees.role })
        .from(employees)
        .where(eq(employees.id, id))
        .get();
      if (!employee) {
        throw employeeNotFound();
      }
      if (employee.role === "admin") {
        throw new HttpError(
          409,
          "ADMIN_ALWAYS_CONFIRMED",
          "An Admin is always Confirmed; change their Role first",
        );
      }
      tx.update(employees)
        .set({ confirmedAt: null, confirmedBy: null })
        .where(eq(employees.id, id))
        .run();
    },
    { behavior: "immediate" },
  );
}

/** The id and username of every Employee, for other features to join in their queries. */
export function employeeNames(db: AppDatabase) {
  return db
    .select({ id: employees.id, username: employees.username })
    .from(employees)
    .as("employee_names");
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
