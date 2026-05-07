import { pool } from '../db.js';
import { hashPassword, verifyPassword, isLegacyHash } from '../lib/auth.js';
import { randomUUID, randomBytes, createHash } from 'crypto';
import type { UserRow, PublicUserRow, CreateUserInput } from '../types/index.js';

// ---------------------------------------------------------------------------
// Token security helpers
// Token lifecycle:
//   generate()  → plain 64-char hex  (sent to user via email / returned to caller)
//   hashToken() → SHA-256 digest     (stored in DB — never the raw token)
//   verify()    → hash incoming token, compare with stored hash
// If the DB is compromised the stored hashes cannot be reversed into valid tokens.
// ---------------------------------------------------------------------------
function generateToken(): string {
  return randomBytes(32).toString('hex'); // 256 bits of entropy
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// User lookups
// ---------------------------------------------------------------------------
export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const result = await pool.query<UserRow>(
    'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  return result.rows[0] ?? null;
}

export async function findUserById(id: string): Promise<PublicUserRow | null> {
  const result = await pool.query<PublicUserRow>(
    'SELECT id, email, name, role, status, force_password_change, phone FROM users WHERE id = $1',
    [id],
  );
  return result.rows[0] ?? null;
}

export async function emailTaken(email: string, excludeId?: string): Promise<boolean> {
  const result = excludeId
    ? await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id != $2', [email, excludeId])
    : await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  return result.rows.length > 0;
}

// ---------------------------------------------------------------------------
// Session management
// ---------------------------------------------------------------------------

/**
 * Deletes all active sessions for a user.
 * Called after password reset so any session opened with the old password
 * is immediately invalidated.
 */
export async function invalidateUserSessions(userId: string): Promise<void> {
  await pool.query(`DELETE FROM session WHERE sess::json->>'userId' = $1`, [userId]);
}

// ---------------------------------------------------------------------------
// Registration & email verification
// ---------------------------------------------------------------------------

/**
 * Creates a new user with status='pending' and email_verified=false.
 * Returns the new user ID and a one-time plain-text verification token.
 * The token is stored in the DB as a SHA-256 hash — never in plain text.
 */
export async function createUser(
  input: CreateUserInput,
): Promise<{ id: string; verificationToken: string }> {
  const id                = randomUUID();
  const plainToken        = generateToken();
  const tokenHash         = hashToken(plainToken);
  const verificationExp   = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 h

  await pool.query(
    `INSERT INTO users
       (id, email, password_hash, role, name, status, phone,
        email_verified, verification_token, verification_expires)
     VALUES ($1, $2, $3, $4, $5, 'pending', $6, false, $7, $8)`,
    [id, input.email, hashPassword(input.password), input.role, input.name,
     input.phone, tokenHash, verificationExp],
  );
  return { id, verificationToken: plainToken };
}

/**
 * Validates a plain-text verification token (looks up its SHA-256 hash).
 * On success: sets email_verified=true, status='active', clears token (single-use).
 */
export async function verifyEmailToken(
  token: string,
): Promise<'ok' | 'expired' | 'invalid' | 'already_verified'> {
  const hash   = hashToken(token);
  const result = await pool.query<{
    id: string;
    email_verified: boolean;
    verification_expires: Date;
  }>(
    'SELECT id, email_verified, verification_expires FROM users WHERE verification_token = $1',
    [hash],
  );

  const user = result.rows[0];
  if (!user) return 'invalid';
  if (user.email_verified) return 'already_verified';
  if (new Date() > new Date(user.verification_expires)) return 'expired';

  // Activate — token consumed (set to null → cannot be reused)
  await pool.query(
    `UPDATE users
     SET email_verified = true, status = 'active',
         verification_token = null, verification_expires = null
     WHERE id = $1`,
    [user.id],
  );
  return 'ok';
}

/**
 * Generates a fresh verification token for an unverified user.
 * Returns the plain-text token (to be emailed), or null if not applicable.
 * The DB stores only the SHA-256 hash.
 */
export async function generateNewVerificationToken(email: string): Promise<string | null> {
  const result = await pool.query<{ id: string; email_verified: boolean }>(
    'SELECT id, email_verified FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  const user = result.rows[0];
  if (!user || user.email_verified) return null;

  const plainToken = generateToken();
  const expires    = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await pool.query(
    'UPDATE users SET verification_token = $1, verification_expires = $2 WHERE id = $3',
    [hashToken(plainToken), expires, user.id],
  );
  return plainToken;
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

/**
 * Creates a password-reset token (15 min TTL).
 * Returns the plain-text token or null if email not found.
 * CALLERS MUST NOT reveal whether the email exists.
 */
export async function generatePasswordResetToken(email: string): Promise<string | null> {
  const result = await pool.query<{ id: string }>(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
    [email],
  );
  const user = result.rows[0];
  if (!user) return null;

  const plainToken = generateToken();
  const expires    = new Date(Date.now() + 15 * 60 * 1000); // 15 min
  await pool.query(
    'UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3',
    [hashToken(plainToken), expires, user.id],
  );
  return plainToken;
}

/**
 * Consumes a password-reset token (single-use):
 *   1. Looks up the SHA-256 hash of the incoming token.
 *   2. Updates the password.
 *   3. Clears the token so it cannot be reused.
 *   4. Invalidates ALL active sessions for the user.
 */
export async function consumePasswordResetToken(
  token: string,
  newPassword: string,
): Promise<'ok' | 'expired' | 'invalid'> {
  const hash   = hashToken(token);
  const result = await pool.query<{ id: string; reset_token_expires: Date }>(
    'SELECT id, reset_token_expires FROM users WHERE reset_token = $1',
    [hash],
  );
  const user = result.rows[0];
  if (!user) return 'invalid';
  if (new Date() > new Date(user.reset_token_expires)) return 'expired';

  // Update password + clear token (single-use) in one statement
  await pool.query(
    `UPDATE users
     SET password_hash = $1, reset_token = null, reset_token_expires = null,
         force_password_change = 0
     WHERE id = $2`,
    [hashPassword(newPassword), user.id],
  );

  // Invalidate all existing sessions — old-password sessions can no longer be used
  await invalidateUserSessions(user.id);

  return 'ok';
}

// ---------------------------------------------------------------------------
// Password helpers
// ---------------------------------------------------------------------------
export async function verifyUserPassword(userId: string, password: string): Promise<boolean> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  );
  const hash = result.rows[0]?.password_hash;
  if (!hash) return false;
  return verifyPassword(password, hash);
}

export async function migrateLegacyHashIfNeeded(user: UserRow, password: string): Promise<void> {
  if (isLegacyHash(user.password_hash)) {
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [hashPassword(password), user.id],
    );
  }
}

export async function changePassword(userId: string, newPassword: string): Promise<void> {
  await pool.query(
    'UPDATE users SET password_hash = $1, force_password_change = 0 WHERE id = $2',
    [hashPassword(newPassword), userId],
  );
}

export async function updateEmail(userId: string, newEmail: string): Promise<void> {
  await pool.query('UPDATE users SET email = $1 WHERE id = $2', [newEmail, userId]);
}
