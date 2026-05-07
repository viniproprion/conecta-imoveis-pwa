import { Router } from 'express';
import type { Request, Response } from 'express';
import * as settingsService from '../services/settingsService.js';

const router = Router();

router.get('/settings', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await settingsService.getAllSettings();
    res.json({ success: true, data });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar configurações do site');
    res.status(500).json({ success: false, error: 'Erro ao buscar configurações' });
  }
});

export default router;
