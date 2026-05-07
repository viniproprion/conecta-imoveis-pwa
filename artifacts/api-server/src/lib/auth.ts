import { scryptSync, randomBytes, timingSafeEqual, createHash } from "crypto";

const LEGACY_SALT = "salt_real_estate";

/**
 * Hashes a password using scrypt with a random per-user salt.
 * Output format: "scrypt:<salt_hex>:<hash_hex>"
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

/**
 * Verifies a password against a stored hash.
 * Supports both the new scrypt format and the legacy SHA-256 format
 * so existing users can still log in after the migration.
 */
export function verifyPassword(password: string, stored: string): boolean {
  if (stored.startsWith("scrypt:")) {
    const parts = stored.split(":");
    const salt = parts[1];
    const storedHash = parts[2];
    if (!salt || !storedHash) return false;
    const derived = scryptSync(password, salt, 64);
    try {
      return timingSafeEqual(Buffer.from(storedHash, "hex"), derived);
    } catch {
      return false;
    }
  }

  // Legacy SHA-256 fallback — used during login to transparently migrate
  const legacy = createHash("sha256")
    .update(password + LEGACY_SALT)
    .digest("hex");
  try {
    return timingSafeEqual(Buffer.from(legacy, "hex"), Buffer.from(stored, "hex"));
  } catch {
    return false;
  }
}

/**
 * Returns true if the stored hash is in the old SHA-256 format.
 * Used to trigger automatic re-hashing on successful login.
 */
export function isLegacyHash(stored: string): boolean {
  return !stored.startsWith("scrypt:");
}

/**
 * Generates a cryptographically secure temporary password.
 */
export function generateTempPassword(): string {
  return randomBytes(9).toString("base64url");
}
