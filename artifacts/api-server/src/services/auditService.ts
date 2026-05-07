import { pool } from '../db.js';
import { randomUUID } from 'crypto';
import { logger } from '../lib/logger.js';

export type AuditAction =
  | 'crm_create'
  | 'crm_status_change'
  | 'crm_financial_update'
  | 'crm_delete'
  | 'property_delete'
  | 'unit_delete'
  | 'user_status_change'
  | 'user_delete'
  | 'user_password_reset'
  | 'site_settings_update';

export interface AuditEntry {
  userId:    string;
  action:    AuditAction;
  entity:    string;
  entityId:  string;
  ip?:       string;
  userAgent?: string;
  before?:   Record<string, unknown>;
  after?:    Record<string, unknown>;
}

/**
 * Fire-and-forget audit log writer.
 * Never throws — audit failures must not block the main request.
 * Never logs sensitive fields (passwords, tokens).
 */
export function logAudit(entry: AuditEntry): void {
  const id     = randomUUID();
  const before = entry.before ? JSON.stringify(entry.before) : null;
  const after  = entry.after  ? JSON.stringify(entry.after)  : null;

  pool
    .query(
      `INSERT INTO audit_logs
         (id, user_id, action, entity, entity_id, ip, user_agent, before_state, after_state)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        entry.userId,
        entry.action,
        entry.entity,
        entry.entityId,
        entry.ip        ?? null,
        entry.userAgent ?? null,
        before,
        after,
      ],
    )
    .catch((err: unknown) => {
      logger.error({ err }, 'audit log write failed');
    });
}
