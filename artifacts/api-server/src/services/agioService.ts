import { pool } from '../db.js';
import { randomUUID } from 'crypto';
import type { AgioRow, CreateAgioInput, UpdateAgioInput } from '../types/index.js';

const SELECT_WITH_AGENT = `
  SELECT a.*, u.name AS agent_name, u.phone AS agent_phone
  FROM agio_listings a
  JOIN users u ON u.id = a.agent_id
`;

export async function listAgios(): Promise<AgioRow[]> {
  const result = await pool.query<AgioRow>(
    `${SELECT_WITH_AGENT} ORDER BY a.created_at DESC`,
  );
  return result.rows;
}

export async function getAgioById(id: string): Promise<AgioRow | null> {
  const result = await pool.query<AgioRow>(
    `${SELECT_WITH_AGENT} WHERE a.id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function createAgio(
  input: CreateAgioInput,
  agentId: string,
): Promise<AgioRow> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO agio_listings
       (id, agent_id, title, price, sector, bedrooms, has_balcony, property_type, description, image_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      id,
      agentId,
      input.title,
      input.price,
      input.sector         ?? null,
      input.bedrooms       ?? null,
      input.has_balcony    ?? false,
      input.property_type  ?? null,
      input.description    ?? null,
      input.image_url      ?? null,
    ],
  );
  const row = await getAgioById(id);
  return row!;
}

/**
 * Updates an agio. Verifies ownership via agentId (defence in depth).
 * Returns null if not found OR if the agio belongs to a different agent.
 */
export async function updateAgio(
  id: string,
  agentId: string,
  input: UpdateAgioInput,
): Promise<AgioRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  let i = 1;

  if (input.title         !== undefined) { sets.push(`title=$${i++}`);         params.push(input.title); }
  if (input.price         !== undefined) { sets.push(`price=$${i++}`);         params.push(input.price); }
  if (input.sector        !== undefined) { sets.push(`sector=$${i++}`);        params.push(input.sector); }
  if (input.bedrooms      !== undefined) { sets.push(`bedrooms=$${i++}`);      params.push(input.bedrooms); }
  if (input.has_balcony   !== undefined) { sets.push(`has_balcony=$${i++}`);   params.push(input.has_balcony); }
  if (input.property_type !== undefined) { sets.push(`property_type=$${i++}`); params.push(input.property_type); }
  if (input.description   !== undefined) { sets.push(`description=$${i++}`);   params.push(input.description); }
  if (input.image_url     !== undefined) { sets.push(`image_url=$${i++}`);     params.push(input.image_url); }

  if (sets.length === 0) return getAgioById(id);

  sets.push(`updated_at=NOW()`);
  params.push(id, agentId);

  const result = await pool.query<{ id: string }>(
    `UPDATE agio_listings SET ${sets.join(', ')} WHERE id=$${i} AND agent_id=$${i + 1} RETURNING id`,
    params,
  );

  if ((result.rowCount ?? 0) === 0) return null;
  return getAgioById(id);
}

/**
 * Deletes an agio. Verifies ownership via agentId (defence in depth).
 * Returns false if not found or not owned by the agent.
 */
export async function deleteAgio(id: string, agentId: string): Promise<boolean> {
  const result = await pool.query(
    'DELETE FROM agio_listings WHERE id = $1 AND agent_id = $2 RETURNING id',
    [id, agentId],
  );
  return (result.rowCount ?? 0) > 0;
}
