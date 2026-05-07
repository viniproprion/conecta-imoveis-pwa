import { pool } from '../db.js';
import { randomUUID } from 'crypto';
import type {
  PropertyRow,
  UnitRow,
  PropertyFilters,
  PaginationMeta,
  CreatePropertyInput,
  UpdatePropertyInput,
  CreateUnitInput,
  UpdateUnitInput,
} from '../types/index.js';

// ---------------------------------------------------------------------------
// Shared SQL fragment: aggregates unit stats per property
// ---------------------------------------------------------------------------
const UNITS_AGG = `
  COUNT(pu.id)::int                                                                                   AS units_total,
  COALESCE(SUM(CASE WHEN pu.status = 'available' THEN 1 ELSE 0 END), 0)::int                        AS units_available,
  COALESCE(SUM(CASE WHEN pu.status = 'reserved'  THEN 1 ELSE 0 END), 0)::int                        AS units_reserved,
  COALESCE(SUM(CASE WHEN pu.status = 'sold'      THEN 1 ELSE 0 END), 0)::int                        AS units_sold,
  MIN(CASE WHEN pu.status = 'available' THEN pu.rooms END)                                           AS avail_rooms_min,
  MAX(CASE WHEN pu.status = 'available' THEN pu.rooms END)                                           AS avail_rooms_max,
  (CASE WHEN COUNT(pu.id) > 0 AND SUM(CASE WHEN pu.status = 'available' THEN 1 ELSE 0 END) = 0
        THEN 1 ELSE 0 END)::int                                                                       AS is_sold_out
`;

// ---------------------------------------------------------------------------
// Property queries
// ---------------------------------------------------------------------------

export interface ListPropertiesResult {
  data: PropertyRow[];
  pagination: PaginationMeta;
}

export async function listProperties(
  filters: PropertyFilters,
  pagination: { page: number; limit: number },
  isAgent: boolean,
): Promise<ListPropertiesResult> {
  const { page, limit } = pagination;
  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: unknown[] = [];
  let i = 1;

  if (filters.city)          { conditions.push(`p.city ILIKE $${i++}`);         params.push(`%${filters.city}%`); }
  if (filters.sector)        { conditions.push(`p.sector ILIKE $${i++}`);       params.push(`%${filters.sector}%`); }
  if (filters.owner_name)    { conditions.push(`p.owner_name ILIKE $${i++}`);   params.push(`%${filters.owner_name}%`); }
  if (filters.property_type) { conditions.push(`p.property_type = $${i++}`);    params.push(filters.property_type); }
  if (filters.condition)     { conditions.push(`p.condition = $${i++}`);        params.push(filters.condition); }
  if (filters.status)        { conditions.push(`p.status = $${i++}`);           params.push(filters.status); }
  if (filters.sale_status)   { conditions.push(`p.sale_status = $${i++}`);      params.push(filters.sale_status); }
  if (filters.rooms)         { conditions.push(`p.rooms = $${i++}`);            params.push(Number(filters.rooms)); }

  const where  = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const having = isAgent
    ? `HAVING (COUNT(pu.id) = 0 OR SUM(CASE WHEN pu.status = 'available' THEN 1 ELSE 0 END) > 0)`
    : '';

  params.push(limit);  // $i
  params.push(offset); // $i+1

  type RowWithTotal = PropertyRow & { _total: number };
  const result = await pool.query<RowWithTotal>(
    `WITH filtered AS (
       SELECT p.*, ${UNITS_AGG}
       FROM   properties p
       LEFT JOIN property_units pu ON pu.property_id = p.id
       ${where}
       GROUP BY p.id
       ${having}
     )
     SELECT *, COUNT(*) OVER()::int AS _total
     FROM   filtered
     ORDER  BY COALESCE(updated_at, created_at) DESC NULLS LAST
     LIMIT  $${i} OFFSET $${i + 1}`,
    params,
  );

  const total = result.rows[0]?._total ?? 0;
  const data  = result.rows.map(({ _total: _t, ...row }) => row as PropertyRow);

  return {
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getPropertyById(id: string): Promise<PropertyRow | null> {
  const result = await pool.query<PropertyRow>(
    `SELECT p.*, ${UNITS_AGG}
     FROM   properties p
     LEFT JOIN property_units pu ON pu.property_id = p.id
     WHERE  p.id = $1
     GROUP  BY p.id`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function getPropertyOwner(propertyId: string): Promise<{ owner_id: string } | null> {
  const result = await pool.query<{ owner_id: string }>(
    'SELECT owner_id FROM properties WHERE id = $1',
    [propertyId],
  );
  return result.rows[0] ?? null;
}

export async function createProperty(
  input: CreatePropertyInput,
  ownerId: string,
  resolvedOwnerName: string,
): Promise<{ id: string }> {
  const id = randomUUID();
  await pool.query(
    `INSERT INTO properties
       (id, title, price, city, phone, owner_id, owner_name, sector, rooms,
        property_type, condition, status, sale_status, has_balcony, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id,
      input.title,
      input.price != null ? input.price : null,
      input.city,
      input.phone,
      ownerId,
      resolvedOwnerName,
      input.sector        ?? null,
      input.rooms != null ? input.rooms : null,
      input.property_type ?? null,
      input.condition     ?? null,
      input.status        ?? null,
      input.sale_status   ?? null,
      input.has_balcony   ?? false,
      input.notes         ?? null,
    ],
  );
  return { id };
}

export async function updateProperty(
  id: string,
  input: UpdatePropertyInput,
  resolvedOwnerName: string,
): Promise<void> {
  await pool.query(
    `UPDATE properties
     SET title=$1, price=$2, city=$3, phone=$4, owner_name=$5,
         sector=$6, rooms=$7, property_type=$8, condition=$9, status=$10,
         sale_status=$11, has_balcony=$12, notes=$13, updated_at=NOW()
     WHERE id=$14`,
    [
      input.title,
      input.price != null ? input.price : null,
      input.city,
      input.phone,
      resolvedOwnerName,
      input.sector        ?? null,
      input.rooms != null ? input.rooms : null,
      input.property_type ?? null,
      input.condition     ?? null,
      input.status        ?? null,
      input.sale_status   ?? null,
      input.has_balcony   ?? false,
      input.notes         ?? null,
      id,
    ],
  );
}

export async function deleteProperty(id: string): Promise<void> {
  await pool.query('DELETE FROM properties WHERE id = $1', [id]);
}

// ---------------------------------------------------------------------------
// Unit queries
// ---------------------------------------------------------------------------

export async function listUnits(propertyId: string): Promise<UnitRow[]> {
  const result = await pool.query<UnitRow>(
    'SELECT * FROM property_units WHERE property_id = $1 ORDER BY label ASC',
    [propertyId],
  );
  return result.rows;
}

export async function getUnit(unitId: string): Promise<UnitRow | null> {
  const result = await pool.query<UnitRow>(
    'SELECT * FROM property_units WHERE id = $1',
    [unitId],
  );
  return result.rows[0] ?? null;
}

export async function createUnit(propertyId: string, input: CreateUnitInput): Promise<UnitRow> {
  const unitId = randomUUID();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<UnitRow>(
      'INSERT INTO property_units (id, property_id, label, status, rooms) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [unitId, propertyId, input.label, input.status, input.rooms != null ? input.rooms : null],
    );
    await client.query('UPDATE properties SET updated_at = NOW() WHERE id = $1', [propertyId]);
    await client.query('COMMIT');
    return result.rows[0]!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateUnit(unitId: string, existing: UnitRow, input: UpdateUnitInput): Promise<UnitRow> {
  const label  = input.label  ?? existing.label;
  const status = (input.status ?? existing.status) as UnitRow['status'];
  const rooms  = input.rooms != null ? input.rooms : existing.rooms;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<UnitRow>(
      'UPDATE property_units SET label=$1, status=$2, rooms=$3 WHERE id=$4 RETURNING *',
      [label, status, rooms, unitId],
    );
    await client.query('UPDATE properties SET updated_at = NOW() WHERE id = $1', [existing.property_id]);
    await client.query('COMMIT');
    return result.rows[0]!;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteUnit(unitId: string, propertyId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM property_units WHERE id = $1', [unitId]);
    await client.query('UPDATE properties SET updated_at = NOW() WHERE id = $1', [propertyId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteAllUnits(propertyId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM property_units WHERE property_id = $1', [propertyId]);
    await client.query('UPDATE properties SET updated_at = NOW() WHERE id = $1', [propertyId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
