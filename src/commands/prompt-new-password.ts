import { createInterface, type Interface } from "node:readline";
import { Writable } from "node:stream";

/** Asks for a new password twice in the terminal without showing it. */
export async function promptNewPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("The new password must be typed in a terminal");
  }
  const readline = createInterface({
    input: process.stdin,
    // Readline echoes what is typed to its output, so the output discards it.
    output: new Writable({ write: (_chunk, _encoding, done) => done() }),
    terminal: true,
    historySize: 0,
  });
  try {
    const password = await askHidden(readline, "New password: ");
    if ((await askHidden(readline, "Repeat new password: ")) !== password) {
      throw new Error("The passwords do not match");
    }
    return password;
  } finally {
    readline.close();
  }
}

function askHidden(readline: Interface, prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    // Ctrl+C and Ctrl+D close the interface without an answer.
    const cancel = () => {
      process.stderr.write("\n");
      reject(new Error("Cancelled"));
    };
    readline.once("close", cancel);
    process.stderr.write(prompt);
    readline.question("", (answer) => {
      readline.off("close", cancel);
      process.stderr.write("\n");
      resolve(answer);
    });
  });
}
