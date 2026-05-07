import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireAuth } from '../middlewares/requireAuth.js';
import * as authService from '../services/authService.js';
import * as propertyService from '../services/propertyService.js';
import { logAudit } from '../services/auditService.js';
import { queryCache, TTL_30S } from '../lib/queryCache.js';
import {
  CreatePropertySchema,
  UpdatePropertySchema,
  CreateUnitSchema,
  UpdateUnitSchema,
  DeletePropertySchema,
} from '../schemas/property.js';
import type { PropertyFilters } from '../types/index.js';

// Cache prefix — shared across all users (mutations bust the whole namespace).
// Property listings are scoped by owner_id / role inside the SQL query, so
// different users always get different cache keys (userId in the key).
const CACHE_PREFIX = 'props:';

function propsCacheKey(userId: string, url: string): string {
  return `${CACHE_PREFIX}${userId}:${url}`;
}

const router = Router();

function clientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0]?.trim() ?? req.ip ?? '';
  return req.ip ?? '';
}

function userAgent(req: Request): string {
  return typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
}

router.use(requireAuth);

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

router.get('/properties', async (req: Request, res: Response): Promise<void> => {
  const q = req.query as Record<string, string>;
  const page  = Math.max(1, parseInt(q.page  || '1',  10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit || '20', 10) || 20));

  const filters: PropertyFilters = {
    city:          q.city          || undefined,
    sector:        q.sector        || undefined,
    owner_name:    q.owner_name    || undefined,
    rooms:         q.rooms         || undefined,
    property_type: q.property_type || undefined,
    condition:     q.condition     || undefined,
    status:        q.status        || undefined,
    sale_status:   q.sale_status   || undefined,
  };

  const cacheKey = propsCacheKey(req.user.id, req.originalUrl);
  const cached = queryCache.get<object>(cacheKey);
  if (cached) { res.json(cached); return; }

  try {
    const result = await propertyService.listProperties(filters, { page, limit }, req.user.role === 'agent');
    const response = { success: true, ...result };
    queryCache.set(cacheKey, response, TTL_30S);
    res.json(response);
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar imóveis');
    res.status(500).json({ success: false, error: 'Erro ao buscar imóveis' });
  }
});

router.get('/properties/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  try {
    const property = await propertyService.getPropertyById(req.params.id);
    if (!property) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }
    res.json({ success: true, data: property });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar imóvel');
    res.status(500).json({ success: false, error: 'Erro ao buscar imóvel' });
  }
});

router.post('/properties', async (req: Request, res: Response): Promise<void> => {
  if (req.user.role !== 'owner') {
    res.status(403).json({ success: false, error: 'Apenas construtores podem cadastrar imóveis' }); return;
  }

  const parsed = CreatePropertySchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  if (!parsed.data.title || !parsed.data.city || !parsed.data.phone) {
    res.status(400).json({ success: false, error: 'Título, cidade e telefone são obrigatórios' }); return;
  }
  if (!parsed.data.property_type || !parsed.data.condition || !parsed.data.status) {
    res.status(400).json({ success: false, error: 'Tipo, condição e status da obra são obrigatórios.' }); return;
  }

  const resolvedOwnerName = parsed.data.owner_name?.trim() || req.user.name;

  try {
    const result = await propertyService.createProperty(parsed.data, req.user.id, resolvedOwnerName);
    queryCache.invalidatePrefix(CACHE_PREFIX);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    req.log.error({ err }, 'Erro ao salvar imóvel');
    res.status(500).json({ success: false, error: 'Erro ao salvar imóvel' });
  }
});

router.put('/properties/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;

  const parsed = UpdatePropertySchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    const prop = await propertyService.getPropertyOwner(id);
    if (!prop) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }
    if (req.user.role !== 'owner' || prop.owner_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }

    const resolvedOwnerName = parsed.data.owner_name?.trim() || req.user.name;
    await propertyService.updateProperty(id, parsed.data, resolvedOwnerName);
    queryCache.invalidatePrefix(CACHE_PREFIX);
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar imóvel');
    res.status(500).json({ success: false, error: 'Erro ao atualizar imóvel' });
  }
});

router.delete('/properties/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;

  const parsed = DeletePropertySchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Senha obrigatória';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    if (!(await authService.verifyUserPassword(req.user.id, parsed.data.password))) {
      res.status(401).json({ success: false, error: 'Senha incorreta' }); return;
    }

    const prop = await propertyService.getPropertyOwner(id);
    if (!prop) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }

    const isOwner = req.user.role === 'owner' && prop.owner_id === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }

    await propertyService.deleteProperty(id);
    queryCache.invalidatePrefix(CACHE_PREFIX);

    logAudit({
      userId:    req.user.id,
      action:    'property_delete',
      entity:    'property',
      entityId:  id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      before:    { owner_id: prop.owner_id },
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao excluir imóvel');
    res.status(500).json({ success: false, error: 'Erro ao excluir imóvel' });
  }
});

// ---------------------------------------------------------------------------
// Units (nested under property)
// ---------------------------------------------------------------------------

router.get('/properties/:id/units', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  try {
    const units = await propertyService.listUnits(req.params.id);
    res.json({ success: true, data: units });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar unidades');
    res.status(500).json({ success: false, error: 'Erro ao buscar unidades' });
  }
});

router.delete('/properties/:id/units', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const prop = await propertyService.getPropertyOwner(id);
    if (!prop) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }
    if (req.user.role !== 'owner' || prop.owner_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }
    await propertyService.deleteAllUnits(id);
    queryCache.invalidatePrefix(CACHE_PREFIX);

    logAudit({
      userId:    req.user.id,
      action:    'unit_delete',
      entity:    'property_units',
      entityId:  id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      before:    { scope: 'all' },
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao excluir unidades');
    res.status(500).json({ success: false, error: 'Erro ao excluir unidades' });
  }
});

router.post('/properties/:id/units', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;

  const parsed = CreateUnitSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    const prop = await propertyService.getPropertyOwner(id);
    if (!prop) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }
    if (req.user.role !== 'owner' || prop.owner_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }
    const unit = await propertyService.createUnit(id, parsed.data);
    queryCache.invalidatePrefix(CACHE_PREFIX);
    res.status(201).json({ success: true, data: unit });
  } catch (err) {
    req.log.error({ err }, 'Erro ao criar unidade');
    res.status(500).json({ success: false, error: 'Erro ao criar unidade' });
  }
});

// ---------------------------------------------------------------------------
// Units (standalone — update/delete by unitId)
// ---------------------------------------------------------------------------

router.put('/units/:unitId', async (req: Request<{ unitId: string }>, res: Response): Promise<void> => {
  const { unitId } = req.params;

  const parsed = UpdateUnitSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    const unit = await propertyService.getUnit(unitId);
    if (!unit) { res.status(404).json({ success: false, error: 'Unidade não encontrada' }); return; }

    const prop = await propertyService.getPropertyOwner(unit.property_id);
    if (!prop) { res.status(404).json({ success: false, error: 'Imóvel não encontrado' }); return; }
    if (req.user.role !== 'owner' || prop.owner_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }

    const updated = await propertyService.updateUnit(unitId, unit, parsed.data);
    queryCache.invalidatePrefix(CACHE_PREFIX);
    res.json({ success: true, data: updated });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar unidade');
    res.status(500).json({ success: false, error: 'Erro ao atualizar unidade' });
  }
});

router.delete('/units/:unitId', async (req: Request<{ unitId: string }>, res: Response): Promise<void> => {
  const { unitId } = req.params;
  try {
    const unit = await propertyService.getUnit(unitId);
    if (!unit) { res.status(404).json({ success: false, error: 'Unidade não encontrada' }); return; }

    const prop = await propertyService.getPropertyOwner(unit.property_id);
    if (!prop || req.user.role !== 'owner' || prop.owner_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão' }); return;
    }

    await propertyService.deleteUnit(unitId, unit.property_id);
    queryCache.invalidatePrefix(CACHE_PREFIX);

    logAudit({
      userId:    req.user.id,
      action:    'unit_delete',
      entity:    'property_unit',
      entityId:  unitId,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      before:    { property_id: unit.property_id },
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao excluir unidade');
    res.status(500).json({ success: false, error: 'Erro ao excluir unidade' });
  }
});

export default router;
