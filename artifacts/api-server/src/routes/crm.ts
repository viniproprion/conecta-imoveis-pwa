import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { requireAuth } from '../middlewares/requireAuth.js';
import * as crmService from '../services/crmService.js';
import { logAudit } from '../services/auditService.js';
import { queryCache, TTL_30S } from '../lib/queryCache.js';
import { CreateCrmItemSchema, PatchCrmItemSchema } from '../schemas/crm.js';
import type { UpdateCrmItemInput } from '../types/index.js';

// Cache key is scoped per user — CRM data is user-private.
// Mutations only bust that agent's cache, not others'.
const CACHE_PREFIX = 'crm:';

function crmCacheKey(userId: string, url: string): string {
  return `${CACHE_PREFIX}${userId}:${url}`;
}

function invalidateCrmCache(userId: string): void {
  queryCache.invalidatePrefix(`${CACHE_PREFIX}${userId}:`);
}

const router = Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function requireAgent(req: Request, res: Response, next: NextFunction): void {
  if (req.user.role !== 'agent') {
    res.status(403).json({ success: false, error: 'Acesso apenas para corretores' });
    return;
  }
  next();
}

function clientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0]?.trim() ?? req.ip ?? '';
  return req.ip ?? '';
}

function userAgent(req: Request): string {
  return typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
}

router.use('/crm', requireAuth, requireAgent);

// ---------------------------------------------------------------------------
// GET /api/crm/items — list agent's items (paginated)
// Query params: ?status=...&page=1&limit=50 (max 200)
// ---------------------------------------------------------------------------
router.get('/crm/items', async (req: Request, res: Response): Promise<void> => {
  const q = req.query as Record<string, string>;
  const status = typeof q.status === 'string' ? q.status : undefined;
  const page   = Math.max(1, parseInt(q.page  ?? '1',  10) || 1);
  const limit  = Math.min(200, Math.max(1, parseInt(q.limit ?? '50', 10) || 50));

  const cacheKey = crmCacheKey(req.user.id, req.originalUrl);
  const cached = queryCache.get<object>(cacheKey);
  if (cached) { res.json(cached); return; }

  try {
    const result = await crmService.listItems(req.user.id, { status, page, limit });
    const response = { success: true, data: result.data, pagination: result.pagination };
    queryCache.set(cacheKey, response, TTL_30S);
    res.json(response);
  } catch (err) {
    req.log.error({ err }, 'Erro ao listar itens CRM');
    res.status(500).json({ success: false, error: 'Erro ao listar itens' });
  }
});

// ---------------------------------------------------------------------------
// POST /api/crm/items — create item
// ---------------------------------------------------------------------------
router.post('/crm/items', async (req: Request, res: Response): Promise<void> => {
  const parsed = CreateCrmItemSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg });
    return;
  }

  try {
    const item = await crmService.createItem(req.user.id, {
      title:            parsed.data.title,
      notes:            parsed.data.notes,
      status:           parsed.data.status,
      property_id:      parsed.data.property_id,
      correspondent:    parsed.data.correspondent,
      next_action_date: parsed.data.next_action_date ?? undefined,
    });

    invalidateCrmCache(req.user.id);

    logAudit({
      userId:    req.user.id,
      action:    'crm_create',
      entity:    'crm_item',
      entityId:  item.id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      after:     { title: item.title, status: item.status },
    });

    res.status(201).json({ success: true, data: item });
  } catch (err) {
    req.log.error({ err }, 'Erro ao criar item CRM');
    res.status(500).json({ success: false, error: 'Erro ao criar item' });
  }
});

// ---------------------------------------------------------------------------
// GET /api/crm/items/:id — get single item
// ---------------------------------------------------------------------------
router.get('/crm/items/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  try {
    const item = await crmService.getItem(req.params.id, req.user.id);
    if (!item) { res.status(404).json({ success: false, error: 'Item não encontrado' }); return; }
    res.json({ success: true, data: item });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar item CRM');
    res.status(500).json({ success: false, error: 'Erro ao buscar item' });
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/crm/items/:id — partial update
// ---------------------------------------------------------------------------
router.patch('/crm/items/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const parsed = PatchCrmItemSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg });
    return;
  }

  const data = parsed.data;

  const needsAudit =
    data.status !== undefined ||
    data.approved_value !== undefined ||
    data.negotiated_value !== undefined ||
    data.commission !== undefined;

  const update: UpdateCrmItemInput = {};
  if ('title'            in data) update.title            = data.title;
  if ('notes'            in data) update.notes            = data.notes ?? '';
  if ('status'           in data) update.status           = data.status;
  if ('property_id'      in data) update.property_id      = data.property_id ?? null;
  if ('correspondent'    in data) update.correspondent    = data.correspondent;
  if ('next_action_date' in data) update.next_action_date = data.next_action_date ?? null;
  if ('visit_time'       in data) update.visit_time       = data.visit_time ?? null;
  if ('imovel_tipo'      in data) update.imovel_tipo      = data.imovel_tipo ?? null;
  if ('imovel_condicao'  in data) update.imovel_condicao  = data.imovel_condicao ?? null;
  if ('reason_flags'     in data) update.reason_flags     = data.reason_flags ?? null;
  if ('approved_value'   in data) update.approved_value   = data.approved_value ?? null;
  if ('negotiated_value' in data) update.negotiated_value = data.negotiated_value ?? null;
  if ('commission'       in data) update.commission       = data.commission ?? null;

  try {
    // Pre-fetch current state only when audit needs a before snapshot
    const itemBefore = needsAudit
      ? await crmService.getItem(req.params.id, req.user.id)
      : null;

    const item = await crmService.updateItem(req.params.id, req.user.id, update);
    if (!item) { res.status(404).json({ success: false, error: 'Item não encontrado' }); return; }

    invalidateCrmCache(req.user.id);

    if (needsAudit && itemBefore) {
      // Status change audit
      if (data.status !== undefined) {
        logAudit({
          userId:    req.user.id,
          action:    'crm_status_change',
          entity:    'crm_item',
          entityId:  req.params.id,
          ip:        clientIp(req),
          userAgent: userAgent(req),
          before:    { status: itemBefore.status },
          after:     { status: item.status },
        });
      }

      // Financial change audit
      if (
        data.approved_value !== undefined ||
        data.negotiated_value !== undefined ||
        data.commission !== undefined
      ) {
        logAudit({
          userId:    req.user.id,
          action:    'crm_financial_update',
          entity:    'crm_item',
          entityId:  req.params.id,
          ip:        clientIp(req),
          userAgent: userAgent(req),
          before: {
            approved_value:   itemBefore.approved_value,
            negotiated_value: itemBefore.negotiated_value,
            commission:       itemBefore.commission,
          },
          after: {
            approved_value:   item.approved_value,
            negotiated_value: item.negotiated_value,
            commission:       item.commission,
          },
        });
      }
    }

    res.json({ success: true, data: item });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar item CRM');
    res.status(500).json({ success: false, error: 'Erro ao atualizar item' });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/crm/items/:id — delete item
// ---------------------------------------------------------------------------
router.delete('/crm/items/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  try {
    // Pre-fetch before deletion so we can record a before snapshot in the audit log
    const itemBefore = await crmService.getItem(req.params.id, req.user.id);
    if (!itemBefore) { res.status(404).json({ success: false, error: 'Item não encontrado' }); return; }

    await crmService.deleteItem(req.params.id, req.user.id);
    invalidateCrmCache(req.user.id);

    logAudit({
      userId:    req.user.id,
      action:    'crm_delete',
      entity:    'crm_item',
      entityId:  req.params.id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      before:    { title: itemBefore.title, status: itemBefore.status },
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao remover item CRM');
    res.status(500).json({ success: false, error: 'Erro ao remover item' });
  }
});

export default router;
