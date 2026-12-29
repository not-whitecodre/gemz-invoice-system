import "server-only";
import { randomInt } from "node:crypto";

// No 0/O, 1/l/I: a temporary password is read aloud or typed from a message, so look-alikes cause lockouts.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random one-time password (14 characters, about 80 bits). It is shown once and must be changed at first sign-in. */
export function generateTempPassword(length = 14): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

export const BCRYPT_COST = 12;
