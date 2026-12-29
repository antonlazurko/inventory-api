import { changeRole } from "../features/auth/index.js";
import { loadConfig } from "../shared/config.js";
import { openDatabase } from "../shared/db/database.js";
import { runCommand } from "./run-command.js";

await runCommand(() => {
  const [username, role, ...rest] = process.argv.slice(2);
  if (!username || !role || rest.length > 0) {
    throw new Error("Usage: npm run employee:set-role -- <username> <admin|staff>");
  }
  changeRole(openDatabase(loadConfig(process.env).databasePath), username, role);
  console.log(`Employee "${username}" now has the Role "${role}"`);
});
