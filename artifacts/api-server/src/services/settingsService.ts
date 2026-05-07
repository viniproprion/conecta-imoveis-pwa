import { pool } from '../db.js';
import { queryCache, TTL_60S } from '../lib/queryCache.js';

export type SettingsMap = Record<string, string>;

const CACHE_KEY = 'site_settings';

export const ALLOWED_KEYS = ['hero_title', 'hero_subtitle', 'cta_text', 'about_text'] as const;

export async function getAllSettings(): Promise<SettingsMap> {
  const cached = queryCache.get<SettingsMap>(CACHE_KEY);
  if (cached) return cached;

  const result = await pool.query<{ key: string; value: string }>(
    'SELECT key, value FROM site_settings',
  );
  const map: SettingsMap = {};
  for (const row of result.rows) {
    map[row.key] = row.value;
  }
  queryCache.set(CACHE_KEY, map, TTL_60S);
  return map;
}

export async function upsertSettings(settings: SettingsMap): Promise<void> {
  const entries = Object.entries(settings);
  if (entries.length === 0) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [key, value] of entries) {
      await client.query(
        `INSERT INTO site_settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, value],
      );
    }
    await client.query('COMMIT');
    queryCache.invalidatePrefix(CACHE_KEY);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
