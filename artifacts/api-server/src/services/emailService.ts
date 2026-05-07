/**
 * Email service — sends transactional emails via Resend.
 *
 * Credential resolution order:
 *  1. RESEND_API_KEY env var  (VPS / any environment)
 *  2. Replit integration proxy (when running inside Replit with connector configured)
 *  3. Console log fallback    (development / no credentials)
 *
 * App URL resolution order (used to build links in emails):
 *  1. APP_URL env var         (set this on VPS; e.g. https://meusistema.com.br)
 *  2. REPLIT_DOMAINS          (automatic inside Replit)
 *  3. REPLIT_DEV_DOMAIN       (automatic inside Replit dev mode)
 *  4. http://localhost:80     (last resort — links work locally)
 */

import { Resend } from 'resend';

const IS_DEV = process.env.NODE_ENV !== 'production';

// ---------------------------------------------------------------------------
// App URL — generic, works on VPS and Replit
// ---------------------------------------------------------------------------
function getAppUrl(): string {
  if (process.env['APP_URL']) return process.env['APP_URL'].replace(/\/$/, '');

  // Replit auto-vars (no-op outside Replit)
  const domains = process.env['REPLIT_DOMAINS'];
  if (domains) return `https://${domains.split(',')[0]}`;
  const dev = process.env['REPLIT_DEV_DOMAIN'];
  if (dev) return `https://${dev}`;

  return 'http://localhost:80';
}

// ---------------------------------------------------------------------------
// Resend client — direct API key or Replit connector fallback
// ---------------------------------------------------------------------------
async function getResendClient(): Promise<{ client: Resend; from: string } | null> {

  // ── 1. Direct RESEND_API_KEY (VPS / any env) ────────────────────────────
  const directKey = process.env['RESEND_API_KEY'];
  if (directKey) {
    const from = process.env['RESEND_FROM_EMAIL'] ?? 'onboarding@resend.dev';
    return { client: new Resend(directKey), from };
  }

  // ── 2. Replit integration connector ─────────────────────────────────────
  const hostname     = process.env['REPLIT_CONNECTORS_HOSTNAME'];
  const xReplitToken = process.env['REPL_IDENTITY']
    ? 'repl ' + process.env['REPL_IDENTITY']
    : process.env['WEB_REPL_RENEWAL']
    ? 'depl ' + process.env['WEB_REPL_RENEWAL']
    : null;

  if (hostname && xReplitToken) {
    try {
      const res = await fetch(
        `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=resend`,
        { headers: { Accept: 'application/json', 'X-Replit-Token': xReplitToken } },
      );
      const data = await res.json() as {
        items?: Array<{ settings: { api_key?: string; from_email?: string } }>;
      };
      const settings = data?.items?.[0]?.settings;
      if (settings?.api_key) {
        const FREE = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'live.com'];
        const connFrom   = settings.from_email ?? '';
        const connDomain = connFrom.split('@')[1] ?? '';
        const defaultFrom = FREE.includes(connDomain)
          ? 'onboarding@resend.dev'
          : connFrom || 'onboarding@resend.dev';
        const from = process.env['RESEND_FROM_EMAIL'] ?? defaultFrom;
        return { client: new Resend(settings.api_key), from };
      }
    } catch {
      // Connector unavailable — fall through to console fallback
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Core sender
// ---------------------------------------------------------------------------
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const resend = await getResendClient();

  if (!resend) {
    // No credentials — log the link to the console so dev/admin can use it manually
    console.warn(`\n[EMAIL] ──────────────────────────────────────────────`);
    console.warn(`[EMAIL] To:      ${to}`);
    console.warn(`[EMAIL] Subject: ${subject}`);
    const match = html.match(/href="([^"]+)"/);
    if (match) console.warn(`[EMAIL] Link:    ${match[1]}`);
    console.warn(`[EMAIL] ──────────────────────────────────────────────\n`);
    return;
  }

  const { error } = await resend.client.emails.send({
    from:    resend.from,
    to:      [to],
    subject,
    html,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------
// Email templates (PT-BR)
// ---------------------------------------------------------------------------
export function buildVerificationEmail(token: string): { subject: string; html: string } {
  const url = `${getAppUrl()}/verify-email?token=${token}`;
  return {
    subject: 'Confirme seu email para ativar sua conta',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 20px;background:#f9fafb">
        <div style="background:#fff;border-radius:16px;padding:32px;border:1px solid #e5e7eb">
          <h2 style="color:#1d4ed8;margin:0 0 8px">Bem-vindo! 🎉</h2>
          <p style="color:#374151;margin:0 0 24px">Clique no botão abaixo para confirmar seu email e ativar sua conta:</p>
          <a href="${url}"
             style="display:inline-block;background:#1d4ed8;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">
            Verificar Email
          </a>
          <p style="color:#6b7280;font-size:13px;margin:24px 0 8px">
            ⏱ Este link expira em <strong>24 horas</strong>.
          </p>
          <p style="color:#6b7280;font-size:13px;margin:0">
            Se você não criou esta conta, ignore este email.
          </p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
          <p style="color:#9ca3af;font-size:11px;word-break:break-all;margin:0">
            Link direto: ${url}
          </p>
        </div>
      </div>
    `,
  };
}

export function buildPasswordResetEmail(token: string): { subject: string; html: string } {
  const url = `${getAppUrl()}/reset-password?token=${token}`;
  return {
    subject: 'Redefinição de senha',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 20px;background:#f9fafb">
        <div style="background:#fff;border-radius:16px;padding:32px;border:1px solid #e5e7eb">
          <h2 style="color:#1d4ed8;margin:0 0 8px">Redefinição de Senha 🔑</h2>
          <p style="color:#374151;margin:0 0 24px">
            Recebemos uma solicitação para redefinir sua senha. Clique no botão abaixo:
          </p>
          <a href="${url}"
             style="display:inline-block;background:#1d4ed8;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">
            Redefinir Senha
          </a>
          <p style="color:#6b7280;font-size:13px;margin:24px 0 8px">
            ⏱ Este link expira em <strong>15 minutos</strong>.
          </p>
          <p style="color:#6b7280;font-size:13px;margin:0">
            Se você não solicitou isso, ignore este email — sua senha não será alterada.
          </p>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
          <p style="color:#9ca3af;font-size:11px;word-break:break-all;margin:0">
            Link direto: ${url}
          </p>
        </div>
      </div>
    `,
  };
}
