import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireAuth, invalidateSessionCache } from '../middlewares/requireAuth.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import * as adminService from '../services/adminService.js';
import * as settingsService from '../services/settingsService.js';
import { logAudit } from '../services/auditService.js';
import { pool } from '../db.js';

const router = Router();

router.use('/admin', requireAuth, requireAdmin);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function clientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') return forwarded.split(',')[0]?.trim() ?? req.ip ?? '';
  return req.ip ?? '';
}

function userAgent(req: Request): string {
  return typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
}

async function getUserSnapshot(id: string): Promise<Record<string, unknown> | null> {
  const result = await pool.query<{ id: string; name: string; email: string; role: string; status: string }>(
    'SELECT id, name, email, role, status FROM users WHERE id = $1',
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status };
}

// ---------------------------------------------------------------------------
// User management
// ---------------------------------------------------------------------------

router.get('/admin/users', async (req: Request, res: Response): Promise<void> => {
  try {
    const users = await adminService.listUsers();
    res.json({ success: true, data: users });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar usuários');
    res.status(500).json({ success: false, error: 'Erro ao buscar usuários' });
  }
});

router.patch('/admin/users/:id/status', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !['active', 'blocked', 'pending'].includes(status)) {
    res.status(400).json({ success: false, error: 'Status inválido' }); return;
  }

  try {
    const userBefore = await getUserSnapshot(id);
    const found = await adminService.setUserStatus(id, status);
    if (!found) { res.status(404).json({ success: false, error: 'Usuário não encontrado' }); return; }

    invalidateSessionCache(id);

    if (userBefore) {
      logAudit({
        userId:    req.user.id,
        action:    'user_status_change',
        entity:    'user',
        entityId:  id,
        ip:        clientIp(req),
        userAgent: userAgent(req),
        before:    { status: userBefore.status },
        after:     { status },
      });
    }

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar status do usuário');
    res.status(500).json({ success: false, error: 'Erro ao atualizar status' });
  }
});

router.patch('/admin/users/:id/reset-password', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;

  if (id === req.user.id) {
    res.status(400).json({ success: false, error: 'Não é possível redefinir a própria senha aqui' }); return;
  }

  try {
    const tempPassword = await adminService.resetUserPassword(id);
    if (tempPassword === null) { res.status(404).json({ success: false, error: 'Usuário não encontrado' }); return; }

    logAudit({
      userId:    req.user.id,
      action:    'user_password_reset',
      entity:    'user',
      entityId:  id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
    });

    res.json({ success: true, data: { tempPassword } });
  } catch (err) {
    req.log.error({ err }, 'Erro ao redefinir senha');
    res.status(500).json({ success: false, error: 'Erro ao redefinir senha' });
  }
});

router.delete('/admin/users/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;

  if (id === req.user.id) {
    res.status(400).json({ success: false, error: 'Não é possível excluir a própria conta' }); return;
  }

  try {
    const userBefore = await getUserSnapshot(id);
    const found = await adminService.deleteUser(id);
    if (!found) { res.status(404).json({ success: false, error: 'Usuário não encontrado' }); return; }

    invalidateSessionCache(id);

    logAudit({
      userId:    req.user.id,
      action:    'user_delete',
      entity:    'user',
      entityId:  id,
      ip:        clientIp(req),
      userAgent: userAgent(req),
      before:    userBefore ?? undefined,
    });

    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao excluir usuário');
    res.status(500).json({ success: false, error: 'Erro ao excluir usuário' });
  }
});

router.patch('/admin/users/:id/name', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;
  const name = ((req.body as { name?: string }).name ?? '').trim();

  if (!name) { res.status(400).json({ success: false, error: 'Nome é obrigatório' }); return; }

  try {
    const found = await adminService.updateUserName(id, name);
    if (!found) { res.status(404).json({ success: false, error: 'Usuário não encontrado' }); return; }
    invalidateSessionCache(id);
    res.json({ success: true, data: { name } });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar nome');
    res.status(500).json({ success: false, error: 'Erro ao atualizar nome' });
  }
});

router.patch('/admin/users/:id/phone', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;
  const phone = ((req.body as { phone?: string }).phone ?? '').trim();

  if (!phone) { res.status(400).json({ success: false, error: 'Telefone é obrigatório' }); return; }

  try {
    const found = await adminService.updateUserPhone(id, phone);
    if (!found) { res.status(404).json({ success: false, error: 'Usuário não encontrado' }); return; }
    res.json({ success: true, data: { phone } });
  } catch (err) {
    req.log.error({ err }, 'Erro ao atualizar telefone');
    res.status(500).json({ success: false, error: 'Erro ao atualizar telefone' });
  }
});

// ---------------------------------------------------------------------------
// Sector management
// ---------------------------------------------------------------------------

router.get('/admin/sectors', async (req: Request, res: Response): Promise<void> => {
  try {
    const sectors = await adminService.listSectors();
    res.json({ success: true, data: sectors });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar setores');
    res.status(500).json({ success: false, error: 'Erro ao buscar setores' });
  }
});

router.post('/admin/sectors', async (req: Request, res: Response): Promise<void> => {
  const name = ((req.body as { name?: string }).name ?? '').trim();

  if (!name) { res.status(400).json({ success: false, error: 'Nome é obrigatório' }); return; }

  try {
    if (await adminService.sectorNameTaken(name)) {
      res.status(409).json({ success: false, error: 'Setor já existe' }); return;
    }
    const sector = await adminService.createSector(name);
    res.status(201).json({ success: true, data: sector });
  } catch (err) {
    req.log.error({ err }, 'Erro ao criar setor');
    res.status(500).json({ success: false, error: 'Erro ao criar setor' });
  }
});

router.delete('/admin/sectors/:id', async (req: Request<{ id: string }>, res: Response): Promise<void> => {
  const { id } = req.params;
  try {
    const found = await adminService.deleteSector(id);
    if (!found) { res.status(404).json({ success: false, error: 'Setor não encontrado' }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao remover setor');
    res.status(500).json({ success: false, error: 'Erro ao remover setor' });
  }
});

// ---------------------------------------------------------------------------
// Site settings
// ---------------------------------------------------------------------------

router.get('/admin/settings', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await settingsService.getAllSettings();
    res.json({ success: true, data });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar configurações');
    res.status(500).json({ success: false, error: 'Erro ao buscar configurações' });
  }
});

router.put('/admin/settings', async (req: Request, res: Response): Promise<void> => {
  const body = req.body as Record<string, unknown>;
  const settings: settingsService.SettingsMap = {};
  for (const key of settingsService.ALLOWED_KEYS) {
    if (typeof body[key] === 'string') {
      settings[key] = (body[key] as string).trim();
    }
  }
  try {
    await settingsService.upsertSettings(settings);
    logAudit({
      userId:    req.user.id,
      action:    'site_settings_update',
      entity:    'site_settings',
      entityId:  'global',
      ip:        req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ?? req.ip ?? '',
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '',
      after:     settings,
    });
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao salvar configurações');
    res.status(500).json({ success: false, error: 'Erro ao salvar configurações' });
  }
});

export default router;
