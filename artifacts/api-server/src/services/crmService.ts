import { pool } from '../db.js';
import { randomUUID } from 'crypto';
import type { CrmItemRow, CreateCrmItemInput, UpdateCrmItemInput } from '../types/index.js';

const CRM_STATUSES = ['lead', 'contato', 'negociacao', 'condicionado', 'reprovado', 'aprovado', 'fechado', 'perdido'] as const;

export interface CrmListResult {
  data: CrmItemRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

/**
 * Lists CRM items belonging to the agent, paginated.
 * Default: page=1, limit=50, max limit=200.
 */
export async function listItems(
  agentId: string,
  options: { status?: string; page?: number; limit?: number } = {},
): Promise<CrmListResult> {
  const safeLimit = Math.min(Math.max(1, options.limit ?? 50), 200);
  const safePage  = Math.max(1, options.page ?? 1);
  const offset    = (safePage - 1) * safeLimit;

  const conditions: string[] = ['c.agent_id = $1'];
  const params: unknown[]    = [agentId];

  const { status } = options;
  if (status && (CRM_STATUSES as readonly string[]).includes(status)) {
    params.push(status);
    conditions.push(`c.status = $${params.length}`);
  }

  const where = conditions.join(' AND ');

  const ORDER = `
    ORDER BY
      CASE c.status
        WHEN 'lead'       THEN 1
        WHEN 'contato'    THEN 2
        WHEN 'negociacao' THEN 3
        WHEN 'fechado'    THEN 4
        WHEN 'perdido'    THEN 5
        ELSE 6
      END,
      c.next_action_date ASC NULLS LAST,
      c.created_at DESC
  `;

  const [countRes, dataRes] = await Promise.all([
    pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM crm_items c WHERE ${where}`,
      params,
    ),
    pool.query<CrmItemRow>(
      `SELECT c.*, p.title AS property_title
       FROM crm_items c
       LEFT JOIN properties p ON p.id = c.property_id
       WHERE ${where}
       ${ORDER}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safeLimit, offset],
    ),
  ]);

  const total = countRes.rows[0]?.total ?? 0;
  return {
    data: dataRes.rows,
    pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) },
  };
}

/**
 * Returns a single CRM item if it belongs to the agent.
 */
export async function getItem(id: string, agentId: string): Promise<CrmItemRow | null> {
  const result = await pool.query<CrmItemRow>(
    `SELECT c.*, p.title AS property_title
     FROM crm_items c
     LEFT JOIN properties p ON p.id = c.property_id
     WHERE c.id = $1 AND c.agent_id = $2`,
    [id, agentId],
  );
  return result.rows[0] ?? null;
}

/**
 * Creates a new CRM item for the agent.
 */
export async function createItem(agentId: string, input: CreateCrmItemInput): Promise<CrmItemRow> {
  const id = randomUUID();
  const result = await pool.query<CrmItemRow>(
    `INSERT INTO crm_items
       (id, agent_id, title, notes, status, property_id, correspondent, next_action_date, reason_flags,
        approved_value, negotiated_value, commission, imovel_tipo, imovel_condicao)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING *`,
    [
      id,
      agentId,
      input.title,
      input.notes ?? null,
      input.status ?? 'lead',
      input.property_id ?? null,
      input.correspondent ?? null,
      input.next_action_date ?? null,
      input.reason_flags ?? null,
      input.approved_value ?? null,
      input.negotiated_value ?? null,
      input.commission ?? null,
      input.imovel_tipo ?? null,
      input.imovel_condicao ?? null,
    ],
  );
  return result.rows[0]!;
}

/**
 * Updates a CRM item. Only updates fields that are explicitly provided.
 * Verifies ownership via agent_id.
 */
export async function updateItem(
  id: string,
  agentId: string,
  input: UpdateCrmItemInput,
): Promise<CrmItemRow | null> {
  const setClauses: string[] = ['updated_at = NOW()'];
  const params: unknown[] = [];

  function addField(col: string, value: unknown): void {
    params.push(value);
    setClauses.push(`${col} = $${params.length}`);
  }

  if (input.title !== undefined)              addField('title', input.title);
  if (input.notes !== undefined)              addField('notes', input.notes);
  if (input.status !== undefined)             addField('status', input.status);
  if ('property_id' in input)                 addField('property_id', input.property_id ?? null);
  if ('imovel_tipo' in input)                 addField('imovel_tipo', input.imovel_tipo ?? null);
  if ('imovel_condicao' in input)             addField('imovel_condicao', input.imovel_condicao ?? null);
  if (input.correspondent !== undefined)      addField('correspondent', input.correspondent);
  if ('next_action_date' in input)            addField('next_action_date', input.next_action_date ?? null);
  if ('visit_time' in input)                  addField('visit_time', input.visit_time ?? null);
  if ('reason_flags' in input)                addField('reason_flags', input.reason_flags ?? null);
  if ('approved_value' in input)              addField('approved_value', input.approved_value ?? null);
  if ('negotiated_value' in input)            addField('negotiated_value', input.negotiated_value ?? null);
  if ('commission' in input)                  addField('commission', input.commission ?? null);

  if (setClauses.length === 1) return getItem(id, agentId);

  params.push(id, agentId);
  const idIdx    = params.length - 1;
  const agentIdx = params.length;

  const result = await pool.query<CrmItemRow>(
    `UPDATE crm_items
     SET ${setClauses.join(', ')}
     WHERE id = $${idIdx} AND agent_id = $${agentIdx}
     RETURNING *`,
    params,
  );
  return result.rows[0] ?? null;
}

/**
 * Deletes a CRM item. Returns false if not found or not owned.
 */
export async function deleteItem(id: string, agentId: string): Promise<boolean> {
  const result = await pool.query(
    'DELETE FROM crm_items WHERE id = $1 AND agent_id = $2 RETURNING id',
    [id, agentId],
  );
  return (result.rowCount ?? 0) > 0;
}
