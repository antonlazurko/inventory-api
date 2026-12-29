import type { AppDatabase } from "../../shared/db/database.js";
import { HttpError } from "../../shared/http/errors.js";
import { employees } from "./auth.schema.js";
import { hashPassword } from "./password.js";
import type { RegistrationInput } from "./validation.js";

export async function registerEmployee(
  db: AppDatabase,
  { username, password }: RegistrationInput,
) {
  const passwordHash = await hashPassword(password);
  const employee = db
    .insert(employees)
    .values({ username: username.toLowerCase(), passwordHash })
    .onConflictDoNothing({ target: employees.username })
    .returning({
      id: employees.id,
      username: employees.username,
      role: employees.role,
    })
    .get();
  if (!employee) {
    throw new HttpError(409, "USERNAME_TAKEN", "Username is already taken");
  }
  return employee;
}
