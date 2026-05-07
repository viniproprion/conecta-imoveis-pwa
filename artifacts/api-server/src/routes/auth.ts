import { Router } from 'express';
import type { Request, Response } from 'express';
import { randomBytes } from 'crypto';
import { verifyPassword } from '../lib/auth.js';
import { requireAuth, invalidateSessionCache } from '../middlewares/requireAuth.js';
import { authLimiter, emailLimiter } from '../lib/rateLimiter.js';
import { isLockedOut, recordFailure, clearAttempts, lockoutSecondsRemaining } from '../lib/loginAttempts.js';
import * as authService from '../services/authService.js';
import * as emailService from '../services/emailService.js';

function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

const router = Router();

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------
router.post('/auth/register', authLimiter, async (req: Request, res: Response): Promise<void> => {
  const { email, password, name, role, phone } = req.body as {
    email?: string; password?: string; name?: string; role?: string; phone?: string;
  };

  if (!email || !password || !name || !role) {
    res.status(400).json({ success: false, error: 'Todos os campos são obrigatórios' }); return;
  }
  if (password.length < 8) {
    res.status(400).json({ success: false, error: 'A senha deve ter pelo menos 8 caracteres' }); return;
  }
  if (!phone?.trim()) {
    res.status(400).json({ success: false, error: 'Telefone é obrigatório' }); return;
  }
  if (!['owner', 'agent'].includes(role)) {
    res.status(400).json({ success: false, error: 'Perfil inválido' }); return;
  }

  try {
    if (await authService.emailTaken(email)) {
      res.status(409).json({ success: false, error: 'Email já cadastrado' }); return;
    }

    const { verificationToken } = await authService.createUser({
      email, password, name, role: role as 'owner' | 'agent', phone: phone.trim(),
    });

    // Fire-and-forget — if email fails user can resend; do not fail registration
    const { subject, html } = emailService.buildVerificationEmail(verificationToken);
    emailService.sendEmail(email, subject, html).catch(err => {
      req.log.error({ err }, 'Falha ao enviar email de verificação');
    });

    res.status(201).json({
      success: true,
      data: { pending: true, message: 'Conta criada! Verifique seu email para ativar.', email },
    });
  } catch (err) {
    req.log.error({ err }, 'Erro ao criar conta');
    res.status(500).json({ success: false, error: 'Erro ao criar conta' });
  }
});

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------
router.post('/auth/login', authLimiter, async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    res.status(400).json({ success: false, error: 'Email e senha são obrigatórios' }); return;
  }

  // Per-user brute-force check (in-memory, 5 attempts / 15 min per email)
  if (isLockedOut(email)) {
    const secs = lockoutSecondsRemaining(email);
    const mins = Math.ceil(secs / 60);
    res.status(429).json({
      success: false,
      error: `Muitas tentativas. Aguarde ${mins} minuto${mins !== 1 ? 's' : ''} e tente novamente.`,
      code: 'USER_LOCKED_OUT',
    });
    return;
  }

  try {
    const user = await authService.findUserByEmail(email);

    if (!user || !verifyPassword(password, user.password_hash)) {
      // Record failure before responding — timing side-channel is acceptable
      recordFailure(email);
      res.status(401).json({ success: false, error: 'Email ou senha inválidos' }); return;
    }

    // Email must be verified before any access
    if (!user.email_verified) {
      res.status(403).json({
        success: false,
        error: 'Verifique seu email para acessar. Verifique sua caixa de entrada.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }

    if (user.status === 'blocked') {
      res.status(403).json({ success: false, error: 'Conta bloqueada. Entre em contacto com o administrador.' }); return;
    }

    // Successful login — clear any accumulated failure counters
    clearAttempts(email);

    await authService.migrateLegacyHashIfNeeded(user, password);

    await new Promise<void>((resolve, reject) => {
      req.session.regenerate((err) => (err ? reject(err) : resolve()));
    });

    // Bind user and generate a fresh per-session CSRF token
    req.session.userId = user.id;
    req.session.csrfToken = generateCsrfToken();

    // Return the CSRF token in the login response so the client can use it
    // immediately without a second round-trip to GET /auth/me.
    // This eliminates the race window between login and the first mutation.
    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        forcePasswordChange: user.force_password_change === 1,
        csrfToken: req.session.csrfToken,
      },
    });
  } catch (err) {
    req.log.error({ err }, 'Erro ao fazer login');
    res.status(500).json({ success: false, error: 'Erro ao fazer login' });
  }
});

// ---------------------------------------------------------------------------
// POST /auth/verify-email
// ---------------------------------------------------------------------------
router.post('/auth/verify-email', async (req: Request, res: Response): Promise<void> => {
  const { token } = req.body as { token?: string };

  if (!token || typeof token !== 'string' || token.length < 32) {
    res.status(400).json({ success: false, error: 'Token inválido' }); return;
  }

  try {
    const outcome = await authService.verifyEmailToken(token);

    if (outcome === 'ok' || outcome === 'already_verified') {
      res.json({ success: true, data: { verified: true, alreadyVerified: outcome === 'already_verified' } });
      return;
    }
    if (outcome === 'expired') {
      res.status(410).json({ success: false, error: 'Link expirado. Solicite um novo email de verificação.', code: 'TOKEN_EXPIRED' }); return;
    }
    res.status(400).json({ success: false, error: 'Link inválido.', code: 'TOKEN_INVALID' });
  } catch (err) {
    req.log.error({ err }, 'Erro ao verificar email');
    res.status(500).json({ success: false, error: 'Erro ao verificar email' });
  }
});

// ---------------------------------------------------------------------------
// POST /auth/resend-verification
// ---------------------------------------------------------------------------
router.post('/auth/resend-verification', emailLimiter, async (req: Request, res: Response): Promise<void> => {
  const { email } = req.body as { email?: string };

  if (!email || typeof email !== 'string') {
    res.status(400).json({ success: false, error: 'Email é obrigatório' }); return;
  }

  try {
    const token = await authService.generateNewVerificationToken(email);

    // Always return success — never reveal whether email is registered
    if (token) {
      const { subject, html } = emailService.buildVerificationEmail(token);
      emailService.sendEmail(email, subject, html).catch(err => {
        req.log.error({ err }, 'Falha ao reenviar email de verificação');
      });
    }

    res.json({
      success: true,
      data: { message: 'Se este email estiver cadastrado e não verificado, você receberá um novo link em breve.' },
    });
  } catch (err) {
    req.log.error({ err }, 'Erro ao reenviar verificação');
    res.status(500).json({ success: false, error: 'Erro ao processar solicitação' });
  }
});

// ---------------------------------------------------------------------------
// POST /auth/forgot-password
// ---------------------------------------------------------------------------
router.post('/auth/forgot-password', emailLimiter, async (req: Request, res: Response): Promise<void> => {
  const { email } = req.body as { email?: string };

  if (!email || typeof email !== 'string') {
    res.status(400).json({ success: false, error: 'Email é obrigatório' }); return;
  }

  // Always return success — never reveal whether email is registered
  const SAFE_RESPONSE = {
    success: true,
    data: { message: 'Se este email estiver cadastrado, você receberá as instruções em breve.' },
  };

  try {
    const token = await authService.generatePasswordResetToken(email);

    if (token) {
      const { subject, html } = emailService.buildPasswordResetEmail(token);
      emailService.sendEmail(email, subject, html).catch(err => {
        req.log.error({ err }, 'Falha ao enviar email de recuperação');
      });
    }

    res.json(SAFE_RESPONSE);
  } catch (err) {
    req.log.error({ err }, 'Erro ao processar recuperação de senha');
    res.json(SAFE_RESPONSE); // still safe response to not reveal errors
  }
});

// ---------------------------------------------------------------------------
// POST /auth/reset-password
// ---------------------------------------------------------------------------
router.post('/auth/reset-password', authLimiter, async (req: Request, res: Response): Promise<void> => {
  const { token, password } = req.body as { token?: string; password?: string };

  if (!token || typeof token !== 'string' || token.length < 32) {
    res.status(400).json({ success: false, error: 'Token inválido' }); return;
  }
  if (!password || password.length < 8) {
    res.status(400).json({ success: false, error: 'A senha deve ter pelo menos 8 caracteres' }); return;
  }

  try {
    const outcome = await authService.consumePasswordResetToken(token, password);

    if (outcome === 'ok') {
      res.json({ success: true, data: { message: 'Senha redefinida com sucesso!' } }); return;
    }
    if (outcome === 'expired') {
      res.status(410).json({ success: false, error: 'Link expirado. Solicite uma nova recuperação de senha.', code: 'TOKEN_EXPIRED' }); return;
    }
    res.status(400).json({ success: false, error: 'Link inválido ou já utilizado.', code: 'TOKEN_INVALID' });
  } catch (err) {
    req.log.error({ err }, 'Erro ao redefinir senha');
    res.status(500).json({ success: false, error: 'Erro ao redefinir senha' });
  }
});

// ---------------------------------------------------------------------------
// Authenticated routes
// ---------------------------------------------------------------------------
router.post('/auth/logout', requireAuth, (req: Request, res: Response): void => {
  const userId = req.user.id;
  invalidateSessionCache(userId);
  req.session.destroy(() => { res.json({ success: true }); });
});

router.get('/auth/me', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await authService.findUserById(req.user.id);
    if (!user) { res.status(401).json({ success: false, error: 'Usuário não encontrado' }); return; }

    // Ensure every authenticated session has a CSRF token.
    // Sessions created before CSRF was introduced won't have one — generate it now.
    if (!req.session.csrfToken) {
      req.session.csrfToken = generateCsrfToken();
    }

    res.json({
      success: true,
      data: {
        ...user,
        forcePasswordChange: user.force_password_change === 1,
        csrfToken: req.session.csrfToken,
      },
    });
  } catch (err) {
    req.log.error({ err }, 'Erro ao buscar perfil');
    res.status(500).json({ success: false, error: 'Erro ao buscar perfil' });
  }
});

router.patch('/auth/change-email', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { newEmail } = req.body as { newEmail?: string };
  if (!newEmail?.includes('@')) {
    res.status(400).json({ success: false, error: 'Email inválido' }); return;
  }
  try {
    if (await authService.emailTaken(newEmail, req.user.id)) {
      res.status(409).json({ success: false, error: 'Este email já está em uso' }); return;
    }
    await authService.updateEmail(req.user.id, newEmail);
    invalidateSessionCache(req.user.id);
    res.json({ success: true, data: { email: newEmail } });
  } catch (err) {
    req.log.error({ err }, 'Erro ao alterar email');
    res.status(500).json({ success: false, error: 'Erro ao alterar email' });
  }
});

router.post('/auth/change-password', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!currentPassword || !newPassword) {
    res.status(400).json({ success: false, error: 'Todos os campos são obrigatórios' }); return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ success: false, error: 'A nova senha deve ter pelo menos 8 caracteres' }); return;
  }
  try {
    if (!(await authService.verifyUserPassword(req.user.id, currentPassword))) {
      res.status(401).json({ success: false, error: 'Senha atual incorreta' }); return;
    }
    await authService.changePassword(req.user.id, newPassword);
    invalidateSessionCache(req.user.id);
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao alterar senha');
    res.status(500).json({ success: false, error: 'Erro ao alterar senha' });
  }
});

router.post('/auth/force-change-password', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { newPassword } = req.body as { newPassword?: string };
  if (!newPassword || newPassword.length < 8) {
    res.status(400).json({ success: false, error: 'A senha deve ter pelo menos 8 caracteres' }); return;
  }
  try {
    const user = await authService.findUserById(req.user.id);
    if (!user) { res.status(401).json({ success: false, error: 'Usuário não encontrado' }); return; }
    if (!user.force_password_change) {
      res.status(403).json({ success: false, error: 'Alteração de senha não requerida' }); return;
    }
    await authService.changePassword(req.user.id, newPassword);
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, 'Erro ao alterar senha forçada');
    res.status(500).json({ success: false, error: 'Erro ao alterar senha' });
  }
});

export default router;
