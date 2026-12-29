import { randomBytes, scrypt } from "node:crypto";

const cost = { N: 2 ** 14, r: 8, p: 5 };
const saltLength = 16;
const keyLength = 32;

/**
 * Hashes a password with a new random salt. The result also records the cost,
 * so that raising it later does not invalidate existing hashes.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt);
  return [
    "scrypt",
    cost.N,
    cost.r,
    cost.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, cost, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}
