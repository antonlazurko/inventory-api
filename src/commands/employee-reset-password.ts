import { resetPassword } from "../features/auth/index.js";
import { loadConfig } from "../shared/config.js";
import { openDatabase } from "../shared/db/database.js";
import { promptNewPassword } from "./prompt-new-password.js";
import { runCommand } from "./run-command.js";

await runCommand(async () => {
  const [username, ...rest] = process.argv.slice(2);
  if (!username || rest.length > 0) {
    throw new Error(
      "Usage: npm run employee:reset-password -- <username>\n" +
        "The new password is asked for and cannot be passed as an argument",
    );
  }
  const password = await promptNewPassword();
  await resetPassword(openDatabase(loadConfig(process.env).databasePath), username, password);
  console.log(`Password of Employee "${username}" was reset and all their sessions ended`);
});
