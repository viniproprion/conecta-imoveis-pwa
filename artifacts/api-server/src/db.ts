import { pool } from "@workspace/db";
import { hashPassword } from "./lib/auth.js";
import { randomUUID } from "crypto";

export { pool };

export async function initDb(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sectors (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('owner', 'agent', 'admin')),
      name TEXT NOT NULL,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      force_password_change INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS force_password_change INTEGER NOT NULL DEFAULT 0`);
  // Email verification & password reset fields
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token TEXT`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_expires TIMESTAMP`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expires TIMESTAMP`);
  // Activate users who were already active before email verification was introduced
  await pool.query(`UPDATE users SET email_verified = true WHERE status = 'active' AND email_verified = false`);
  // Indexes for fast token lookups
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_verification_token ON users(verification_token) WHERE verification_token IS NOT NULL`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users(reset_token) WHERE reset_token IS NOT NULL`);

  // Enforce status to the three known values.
  // Uses DO block to guard against re-adding an existing constraint.
  await pool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'users_status_check'
          AND conrelid = 'users'::regclass
      ) THEN
        ALTER TABLE users
          ADD CONSTRAINT users_status_check
          CHECK (status IN ('active', 'pending', 'blocked'));
      END IF;
    END $$
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      price NUMERIC(15,2),
      city TEXT NOT NULL,
      phone TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id),
      -- owner_name is intentionally denormalized: it is copied from users.name
      -- at create/update time and kept in sync by adminService.updateUserName().
      owner_name TEXT NOT NULL,
      sector TEXT,
      rooms INTEGER,
      property_type TEXT,
      condition TEXT,
      status TEXT,
      sale_status TEXT,
      notes TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP
    )
  `);

  // Migrate price column to NUMERIC(15,2) for monetary precision
  await pool.query(`
    ALTER TABLE properties
      ALTER COLUMN price TYPE NUMERIC(15,2) USING price::NUMERIC(15,2)
  `).catch(() => {
    // Column may already be NUMERIC — safe to ignore if type matches
  });

  await pool.query(`ALTER TABLE properties ADD COLUMN IF NOT EXISTS sale_status TEXT`);
  await pool.query(`ALTER TABLE properties ADD COLUMN IF NOT EXISTS has_balcony BOOLEAN NOT NULL DEFAULT false`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS agio_listings (
      id          TEXT PRIMARY KEY,
      agent_id    TEXT NOT NULL REFERENCES users(id),
      title       TEXT NOT NULL,
      price       NUMERIC(15,2) NOT NULL,
      sector      TEXT,
      bedrooms    INTEGER,
      has_balcony BOOLEAN NOT NULL DEFAULT false,
      description TEXT,
      image_url   TEXT,
      created_at  TIMESTAMP DEFAULT NOW(),
      updated_at  TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS property_units (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'reserved', 'sold')),
      rooms INTEGER
    )
  `);

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_property_units_property_id ON property_units(property_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_properties_owner_id ON properties(owner_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_properties_updated_at ON properties(updated_at DESC)`);

  // ---------------------------------------------------------------------------
  // CRM — agent deal/pipeline agenda (crm_items)
  // ---------------------------------------------------------------------------
  await pool.query(`
    CREATE TABLE IF NOT EXISTS crm_items (
      id                TEXT PRIMARY KEY,
      agent_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title             TEXT NOT NULL,
      notes             TEXT,
      status            TEXT NOT NULL DEFAULT 'lead'
                          CHECK (status IN ('lead','contato','negociacao','condicionado','reprovado','aprovado','fechado','perdido')),
      property_id       TEXT REFERENCES properties(id) ON DELETE SET NULL,
      correspondent     TEXT,
      next_action_date  DATE,
      created_at        TIMESTAMP DEFAULT NOW(),
      updated_at        TIMESTAMP DEFAULT NOW()
    )
  `);
  // Idempotent column additions (migrations for existing DBs)
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS reason_flags     TEXT`);
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS approved_value   NUMERIC(15,2)`);
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS negotiated_value NUMERIC(15,2)`);
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS commission       NUMERIC(15,2)`);
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS imovel_tipo      TEXT`);
  await pool.query(`ALTER TABLE crm_items ADD COLUMN IF NOT EXISTS visit_time       TEXT`);

  // Repair status CHECK constraint on existing DBs (may have old 5-value constraint)
  await pool.query(`
    DO $$ BEGIN
      ALTER TABLE crm_items DROP CONSTRAINT IF EXISTS crm_items_status_check;
      ALTER TABLE crm_items
        ADD CONSTRAINT crm_items_status_check
        CHECK (status IN ('lead','contato','negociacao','condicionado','reprovado','aprovado','fechado','perdido'));
    EXCEPTION WHEN others THEN NULL;
    END $$
  `);

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_crm_items_agent_id    ON crm_items(agent_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_crm_items_next_action  ON crm_items(agent_id, next_action_date)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_crm_items_status       ON crm_items(agent_id, status)`);

  // Fix agio_listings FK: ensure ON DELETE CASCADE (safe re-add)
  await pool.query(`
    DO $$ BEGIN
      ALTER TABLE agio_listings DROP CONSTRAINT IF EXISTS agio_listings_agent_id_fkey;
      ALTER TABLE agio_listings
        ADD CONSTRAINT agio_listings_agent_id_fkey
        FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE CASCADE;
    EXCEPTION WHEN others THEN NULL;
    END $$
  `);

  // Add updated_at to property_units for optimistic-concurrency groundwork
  await pool.query(`ALTER TABLE property_units ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`);

  // ---------------------------------------------------------------------------
  // Audit log — append-only record of critical mutations
  // ---------------------------------------------------------------------------
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id           TEXT PRIMARY KEY,
      user_id      TEXT NOT NULL,
      action       TEXT NOT NULL,
      entity       TEXT NOT NULL,
      entity_id    TEXT NOT NULL,
      ip           TEXT,
      user_agent   TEXT,
      before_state TEXT,
      after_state  TEXT,
      created_at   TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  // Idempotent upgrades for existing audit_logs tables (adds columns added after initial deploy)
  await pool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS ip           TEXT`);
  await pool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_agent   TEXT`);
  await pool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS before_state TEXT`);
  await pool.query(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS after_state  TEXT`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id   ON audit_logs(user_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_entity    ON audit_logs(entity, entity_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_audit_logs_created   ON audit_logs(created_at DESC)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, name, status, force_password_change)
     VALUES ($1, $2, $3, 'admin', 'Admin', 'active', 1)
     ON CONFLICT (email) DO NOTHING`,
    [randomUUID(), "admin@admin.com", hashPassword("123456")]
  );
}
