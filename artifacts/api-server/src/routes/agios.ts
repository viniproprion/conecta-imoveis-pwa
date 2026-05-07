import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireAuth } from '../middlewares/requireAuth.js';
import * as agioService from '../services/agioService.js';
import { queryCache, TTL_60S } from '../lib/queryCache.js';
import { CreateAgioSchema, UpdateAgioSchema } from '../schemas/agio.js';

// Agios are visible to all authenticated users with no per-user filtering,
// so the cache key is URL-only (shared across users). TTL is 60 s because
// agio listings change less frequently than properties.
const CACHE_PREFIX = 'agios:';

function invalidateAgiosCache(): void {
  queryCache.invalidatePrefix(CACHE_PREFIX);
}

const router = Router();

router.use(requireAuth);

// GET /agios — all authenticated users can list
router.get('/agios', async (req: Request, res: Response): Promise<void> => {
  const cacheKey = `${CACHE_PREFIX}${req.originalUrl}`;
  const cached = queryCache.get<object>(cacheKey);
  if (cached) { res.json(cached); return; }

  try {
    const data = await agioService.listAgios();
    const response = { success: true, data };
    queryCache.set(cacheKey, response, TTL_60S);
    res.json(response);
  } catch (err) {
    req.log.error({ err }, 'Erro ao listar ágios');
    res.status(500).json({ success: false, error: 'Erro ao listar ágios' });
  }
});

// GET /agios/:id — all authenticated users can view
router.get('/agios/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  try {
    const agio = await agioService.getAgioById(req.params.id);
    if (!agio) { res.status(404).json({ success: false, error: 'Ágio não encontrado' }); return; }
    res.json({ success: true, data: agio });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar ágio');
    res.status(500).json({ success: false, error: 'Erro ao buscar ágio' });
  }
});

// POST /agios — agents only
router.post('/agios', async (req: Request, res: Response): Promise<void> => {
  if (req.user.role !== 'agent') {
    res.status(403).json({ success: false, error: 'Apenas corretores podem publicar ágios' }); return;
  }

  const parsed = CreateAgioSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    const agio = await agioService.createAgio(parsed.data, req.user.id);
    invalidateAgiosCache();
    res.status(201).json({ success: true, data: agio });
  } catch (err) {
    req.log.error({ err }, 'Erro ao criar ágio');
    res.status(500).json({ success: false, error: 'Erro ao criar ágio' });
  }
});

// PATCH /agios/:id — owner agent only
router.patch('/agios/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  if (req.user.role !== 'agent') {
    res.status(403).json({ success: false, error: 'Apenas corretores podem editar ágios' }); return;
  }

  const parsed = UpdateAgioSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.errors[0]?.message ?? 'Dados inválidos';
    res.status(400).json({ success: false, error: msg }); return;
  }

  try {
    const existing = await agioService.getAgioById(req.params.id);
    if (!existing) { res.status(404).json({ success: false, error: 'Ágio não encontrado' }); return; }
    if (existing.agent_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão para editar este ágio' }); return;
    }

    const updated = await agioService.updateAgio(req.params.id, req.user.id, parsed.data);
    if (!updated) { res.status(404).json({ success: false, error: 'Ágio não encontrado' }); return; }
    invalidateAgiosCache();
    res.json({ success: true, data: updated });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar ágio');
    res.status(500).json({ success: false, error: 'Erro ao atualizar ágio' });
  }
});

// DELETE /agios/:id — owner agent only
router.delete('/agios/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  if (req.user.role !== 'agent') {
    res.status(403).json({ success: false, error: 'Apenas corretores podem remover ágios' }); return;
  }

  try {
    const existing = await agioService.getAgioById(req.params.id);
    if (!existing) { res.status(404).json({ success: false, error: 'Ágio não encontrado' }); return; }
    if (existing.agent_id !== req.user.id) {
      res.status(403).json({ success: false, error: 'Sem permissão para remover este ágio' }); return;
    }

    const deleted = await agioService.deleteAgio(req.params.id, req.user.id);
    if (!deleted) { res.status(404).json({ success: false, error: 'Ágio não encontrado' }); return; }
    invalidateAgiosCache();
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao remover ágio');
    res.status(500).json({ success: false, error: 'Erro ao remover ágio' });
  }
});

export default router;
