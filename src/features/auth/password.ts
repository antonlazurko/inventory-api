import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";

const cost = { N: 2 ** 14, r: 8, p: 5 };
const saltLength = 16;
const keyLength = 32;

/**
 * Hashes a password with a new random salt. The result also records the cost,
 * so that raising it later does not invalidate existing hashes.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt, cost);
  return [
    "scrypt",
    cost.N,
    cost.r,
    cost.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/** Checks a password against a hash made by `hashPassword`, using its cost. */
export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  const [, N, r, p, salt, key] = passwordHash.split("$");
  if (!salt || !key) {
    throw new Error("Stored password hash is malformed");
  }
  const actualKey = await deriveKey(password, Buffer.from(salt, "base64"), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(actualKey, Buffer.from(key, "base64"));
}

function deriveKey(
  password: string,
  salt: Buffer,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}
