/**
 * Lightweight error monitoring.
 *
 * Two layers of protection:
 *  1. All HTTP 500 errors are captured in app.ts error handler and forwarded here.
 *  2. Uncaught exceptions / unhandled promise rejections are caught in index.ts.
 *
 * Activation:
 *  - Set MONITORING_WEBHOOK_URL to a Slack or Discord incoming-webhook URL.
 *  - If the variable is absent, errors are only logged via pino (always on).
 *
 * Slack:    https://api.slack.com/messaging/webhooks
 * Discord:  https://support.discord.com/hc/en-us/articles/228383668
 */
import { logger } from './logger.js';

const webhookUrl = process.env['MONITORING_WEBHOOK_URL'];

if (webhookUrl) {
  logger.info('Error monitoring webhook configured');
} else {
  logger.warn(
    'MONITORING_WEBHOOK_URL not set — errors logged locally only. ' +
    'Set this secret with a Slack or Discord webhook URL to receive alerts.',
  );
}

// ---------------------------------------------------------------------------
// Core alert sender
// ---------------------------------------------------------------------------
async function sendAlert(title: string, body: string): Promise<void> {
  if (!webhookUrl) return;

  // Works for both Slack and Discord incoming webhooks
  const payload = webhookUrl.includes('discord')
    ? { content: `🚨 **${title}**\n\`\`\`\n${body.slice(0, 1800)}\n\`\`\`` }
    : { text: `🚨 *${title}*\n\`\`\`\n${body.slice(0, 2800)}\n\`\`\`` };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Never let the alert mechanism crash the server
    logger.error({ err }, 'Failed to send monitoring alert');
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Capture an HTTP 500 error from the Express error handler. */
export function captureError(err: unknown, context: Record<string, unknown> = {}): void {
  const message = err instanceof Error ? err.message : String(err);
  const stack   = err instanceof Error ? (err.stack ?? '') : '';
  const appUrl = process.env['APP_URL']
    ?? (process.env['REPLIT_DOMAINS'] ? `https://${process.env['REPLIT_DOMAINS'].split(',')[0]}` : null)
    ?? 'dev';

  const body = [
    `App: ${appUrl}`,
    `Context: ${JSON.stringify(context)}`,
    `Error: ${message}`,
    stack ? `Stack:\n${stack.split('\n').slice(0, 8).join('\n')}` : '',
  ].filter(Boolean).join('\n');

  logger.error({ err, ...context }, 'Captured server error');
  void sendAlert('Server Error (500)', body);
}

/** Capture a process-level crash (uncaughtException / unhandledRejection). */
export function captureCrash(err: unknown, origin: string): void {
  const message = err instanceof Error ? err.message : String(err);
  const stack   = err instanceof Error ? (err.stack ?? '') : '';
  const appUrl = process.env['APP_URL']
    ?? (process.env['REPLIT_DOMAINS'] ? `https://${process.env['REPLIT_DOMAINS'].split(',')[0]}` : null)
    ?? 'dev';

  const body = [
    `App: ${appUrl}`,
    `Origin: ${origin}`,
    `Error: ${message}`,
    stack ? `Stack:\n${stack.split('\n').slice(0, 10).join('\n')}` : '',
  ].filter(Boolean).join('\n');

  logger.fatal({ err, origin }, 'Process-level crash — sending alert');
  // Fire-and-forget: we're crashing, don't await
  void sendAlert(`CRASH: ${origin}`, body);
}
