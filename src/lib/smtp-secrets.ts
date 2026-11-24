import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// The mailbox password is stored encrypted and never leaves the server. The key is a deployment secret:
// 32 random bytes, base64 (`openssl rand -base64 32`), in SMTP_SETTINGS_ENCRYPTION_KEY.
const MISSING_KEY = "Email settings are unavailable. Ask the deployment administrator to configure SMTP_SETTINGS_ENCRYPTION_KEY.";

function key(): Buffer {
  const value = process.env.SMTP_SETTINGS_ENCRYPTION_KEY ?? "";
  const bytes = Buffer.from(value, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== value) throw new Error(MISSING_KEY);
  return bytes;
}

export function smtpEncryptionConfigured(): boolean {
  try {
    key();
    return true;
  } catch {
    return false;
  }
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string {
  const [version, iv, tag, body] = stored.split(":");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("The saved email password can't be read. Enter it again and save.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  } catch (err) {
    if (err instanceof Error && err.message === MISSING_KEY) throw err;
    throw new Error("The saved email password can't be read. Enter it again and save.");
  }
}

// A successful connection check is a short-lived signed ticket tied to the exact settings that were checked, so
// Save only accepts settings that passed a check in the last 10 minutes and were not edited afterwards. No state is
// kept in the database.
export const CHECK_VALID_MS = 10 * 60 * 1000;

function fingerprint(parts: { host: string; port: number; username: string; password: string }): string {
  return createHash("sha256").update(JSON.stringify([parts.host, parts.port, parts.username, parts.password])).digest("hex");
}

function sign(payload: string): string {
  return createHmac("sha256", key()).update(payload).digest("base64url");
}

export function issueCheckTicket(parts: Parameters<typeof fingerprint>[0]): string {
  const payload = Buffer.from(JSON.stringify({ fp: fingerprint(parts), exp: Date.now() + CHECK_VALID_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function checkTicketIsValid(ticket: string, parts: Parameters<typeof fingerprint>[0]): boolean {
  const [payload, signature] = (ticket ?? "").split(".");
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { fp?: string; exp?: number };
    return data.fp === fingerprint(parts) && typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}
