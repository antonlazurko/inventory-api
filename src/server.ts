import { createApp } from "./app.js";
import { loadConfig } from "./shared/config.js";
import { openDatabase } from "./shared/db/database.js";

try {
  const config = loadConfig(process.env);
  const db = openDatabase(config.databasePath);

  createApp(db).listen(config.port, (error) => {
    if (error) {
      exitWithError(error);
    }
    console.log(`Server listening on http://localhost:${config.port}`);
  });
} catch (error) {
  exitWithError(error);
}

function exitWithError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Failed to start: ${message}`);
  process.exit(1);
}
