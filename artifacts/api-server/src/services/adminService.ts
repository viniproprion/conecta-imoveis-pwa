import { pool } from '../db.js';
import { hashPassword, generateTempPassword } from '../lib/auth.js';
import { randomUUID } from 'crypto';
import type { AdminUserRow, SectorRow } from '../types/index.js';

// ---------------------------------------------------------------------------
// User management
// ---------------------------------------------------------------------------

export async function listUsers(): Promise<AdminUserRow[]> {
  const result = await pool.query<AdminUserRow>(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at,
            COUNT(p.id)::int AS property_count
     FROM   users u
     LEFT JOIN properties p ON p.owner_id = u.id
     GROUP  BY u.id
     ORDER  BY u.created_at DESC`,
  );
  return result.rows;
}

/**
 * Updates the user's status atomically via RETURNING.
 * Returns false if no user with that ID exists — eliminates the TOCTOU race
 * between a separate existence check and the actual update.
 */
export async function setUserStatus(id: string, status: string): Promise<boolean> {
  const result = await pool.query(
    'UPDATE users SET status = $1 WHERE id = $2 RETURNING id',
    [status, id],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * Generates and stores a cryptographically secure temporary password.
 * Sets force_password_change so the user is prompted to change it on next login.
 * Returns the plain-text temporary password, or null if the user was not found.
 */
export async function resetUserPassword(id: string): Promise<string | null> {
  const tempPassword = generateTempPassword();
  const result = await pool.query(
    'UPDATE users SET password_hash = $1, force_password_change = 1 WHERE id = $2 RETURNING id',
    [hashPassword(tempPassword), id],
  );
  if ((result.rowCount ?? 0) === 0) return null;
  return tempPassword;
}

/**
 * Deletes a user and all their properties in a single transaction.
 * Returns false if no user with that ID exists.
 */
export async function deleteUser(id: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM properties WHERE owner_id = $1', [id]);
    const result = await client.query(
      'DELETE FROM users WHERE id = $1 RETURNING id',
      [id],
    );
    await client.query('COMMIT');
    return (result.rowCount ?? 0) > 0;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Updates the user's display name and keeps properties.owner_name in sync.
 * Both updates run inside a transaction. Returns false if the user was not found.
 * Detects non-existence via RETURNING instead of a prior SELECT (no TOCTOU).
 */
export async function updateUserName(id: string, name: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'UPDATE users SET name = $1 WHERE id = $2 RETURNING id',
      [name, id],
    );
    if ((result.rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    await client.query(
      'UPDATE properties SET owner_name = $1 WHERE owner_id = $2',
      [name, id],
    );
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Updates the user's phone number.
 * Returns false if no user with that ID exists.
 */
export async function updateUserPhone(id: string, phone: string): Promise<boolean> {
  const result = await pool.query(
    'UPDATE users SET phone = $1 WHERE id = $2 RETURNING id',
    [phone, id],
  );
  return (result.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Sector management
// ---------------------------------------------------------------------------

export async function listSectors(): Promise<SectorRow[]> {
  const result = await pool.query<SectorRow>('SELECT * FROM sectors ORDER BY name ASC');
  return result.rows;
}

export async function sectorNameTaken(name: string): Promise<boolean> {
  const result = await pool.query(
    'SELECT id FROM sectors WHERE LOWER(name) = LOWER($1)',
    [name],
  );
  return result.rows.length > 0;
}

export async function createSector(name: string): Promise<SectorRow> {
  const id = randomUUID();
  await pool.query('INSERT INTO sectors (id, name) VALUES ($1, $2)', [id, name]);
  return { id, name };
}

/**
 * Deletes a sector by ID.
 * Returns false if no sector with that ID exists.
 */
export async function deleteSector(id: string): Promise<boolean> {
  const result = await pool.query(
    'DELETE FROM sectors WHERE id = $1 RETURNING id',
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}
