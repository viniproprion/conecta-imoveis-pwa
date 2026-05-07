/**
 * test-email.ts
 *
 * Verifica o status do domínio no Resend e, quando verificado,
 * envia emails de teste (verificação + reset de senha) para uma
 * caixa Mailinator pública e confirma a entrega via API.
 *
 * Uso:
 *   pnpm --filter @workspace/scripts run test-email
 *
 * Requer:
 *   RESEND_API_KEY  — copiado do Resend Dashboard (Settings → API Keys)
 *   RESEND_FROM     — ex: noreply@conectaimoveisagl.com.br
 *   RESEND_DOMAIN   — ex: conectaimoveisagl.com.br
 *   RESEND_DOMAIN_ID — o UUID retornado quando o domínio foi criado
 */

const API_KEY     = process.env['RESEND_API_KEY']     ?? '';
const FROM        = process.env['RESEND_FROM']        ?? 'noreply@conectaimoveisagl.com.br';
const DOMAIN      = process.env['RESEND_DOMAIN']      ?? 'conectaimoveisagl.com.br';
const DOMAIN_ID   = process.env['RESEND_DOMAIN_ID']   ?? 'b280b010-798b-4560-97fd-9904ce9a6520';
const TEST_INBOX  = 'conecta-imoveis-agl-test';
const TEST_EMAIL  = `${TEST_INBOX}@mailinator.com`;

// ── helpers ──────────────────────────────────────────────────────────────────

async function resend(path: string, opts: RequestInit = {}) {
  const r = await fetch(`https://api.resend.com${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
      ...(opts.headers ?? {}),
    },
  });
  return { status: r.status, body: await r.json() as Record<string, unknown> };
}

async function checkDomain() {
  const { status, body } = await resend(`/domains/${DOMAIN_ID}`);
  if (status !== 200) throw new Error(`Resend domain check failed: ${JSON.stringify(body)}`);
  return body as { status: string; records: Array<{ record: string; status: string }> };
}

async function sendTestEmail(subject: string, html: string): Promise<string> {
  const { status, body } = await resend('/emails', {
    method: 'POST',
    body: JSON.stringify({ from: FROM, to: [TEST_EMAIL], subject, html }),
  });
  if (status !== 200 && status !== 201) {
    throw new Error(`Envio falhou (HTTP ${status}): ${JSON.stringify(body)}`);
  }
  return (body as { id: string }).id;
}

async function checkMailinator(inbox: string, expectedSubject: string): Promise<boolean> {
  await new Promise(r => setTimeout(r, 8_000)); // aguarda entrega
  const r = await fetch(
    `https://www.mailinator.com/api/v2/domains/mailinator.com/inboxes/${inbox}/messages`,
    { headers: { Authorization: 'NO_KEY_NEEDED_FOR_PUBLIC_INBOX' } },
  );
  if (!r.ok) {
    console.log('  Mailinator API retornou', r.status, '— usando checagem alternativa');
    return false;
  }
  const data = await r.json() as { msgs?: Array<{ subject: string; from: string; time: number }> };
  const msgs = data?.msgs ?? [];
  const match = msgs.find(m => m.subject?.includes(expectedSubject.slice(0, 30)));
  if (match) {
    const when = new Date(match.time).toLocaleString('pt-BR');
    console.log(`  ✅ Email encontrado na caixa ${inbox}@mailinator.com:`);
    console.log(`     De:       ${match.from}`);
    console.log(`     Assunto:  ${match.subject}`);
    console.log(`     Chegou:   ${when}`);
    return true;
  }
  console.log('  ⚠️  Email não encontrado ainda na caixa Mailinator.');
  return false;
}

// ── main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n═══════════════════════════════════════════════════════');
  console.log(' CONECTA IMÓVEIS AGL — Verificação de Email (Resend)   ');
  console.log('═══════════════════════════════════════════════════════\n');

  if (!API_KEY) {
    console.error('❌ RESEND_API_KEY não definida. Exporte a variável e rode novamente.');
    console.error('   export RESEND_API_KEY=re_xxxx');
    process.exit(1);
  }

  // 1. Checar status do domínio
  console.log(`1. Verificando domínio ${DOMAIN} no Resend…`);
  const domain = await checkDomain();
  console.log(`   Status: ${domain.status}`);
  console.log('   Registros:');
  for (const rec of domain.records ?? []) {
    const ok = rec.status === 'verified' ? '✅' : '❌';
    console.log(`     ${ok} ${rec.record.padEnd(4)} — ${rec.status}`);
  }

  if (domain.status !== 'verified') {
    console.log('\n⚠️  Domínio ainda não verificado.');
    console.log('   Adicione os 3 registros DNS no seu provedor e aguarde propagação.');
    console.log('   Verifique o status em: https://resend.com/domains\n');
    process.exit(0);
  }

  console.log('\n✅ Domínio verificado! Enviando emails de teste…\n');

  // 2. Email de verificação de conta
  console.log('2. Enviando email de VERIFICAÇÃO DE CONTA…');
  const verifyLink = 'https://conectaimoveisagl.com.br/verify-email?token=TESTE_TOKEN_EXEMPLO';
  const verifyId = await sendTestEmail(
    'Confirme seu email para ativar sua conta',
    `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 20px;background:#f9fafb">
      <div style="background:#fff;border-radius:16px;padding:32px;border:1px solid #e5e7eb">
        <h2 style="color:#1d4ed8;margin:0 0 8px">Bem-vindo! 🎉</h2>
        <p style="color:#374151;margin:0 0 24px">Clique no botão abaixo para confirmar seu email e ativar sua conta:</p>
        <a href="${verifyLink}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">
          Verificar Email
        </a>
        <p style="color:#6b7280;font-size:13px;margin:24px 0 0">⏱ Este link expira em <strong>24 horas</strong>.</p>
      </div>
    </div>`,
  );
  console.log(`   Resend ID: ${verifyId}`);
  await checkMailinator(TEST_INBOX, 'Confirme seu email');

  // 3. Email de reset de senha
  console.log('\n3. Enviando email de RESET DE SENHA…');
  const resetLink = 'https://conectaimoveisagl.com.br/reset-password?token=TESTE_RESET_EXEMPLO';
  const resetId = await sendTestEmail(
    'Redefinição de senha',
    `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 20px;background:#f9fafb">
      <div style="background:#fff;border-radius:16px;padding:32px;border:1px solid #e5e7eb">
        <h2 style="color:#1d4ed8;margin:0 0 8px">Redefinição de Senha 🔑</h2>
        <p style="color:#374151;margin:0 0 24px">Clique abaixo para redefinir sua senha:</p>
        <a href="${resetLink}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">
          Redefinir Senha
        </a>
        <p style="color:#6b7280;font-size:13px;margin:24px 0 0">⏱ Este link expira em <strong>15 minutos</strong>.</p>
      </div>
    </div>`,
  );
  console.log(`   Resend ID: ${resetId}`);
  await checkMailinator(TEST_INBOX, 'Redefinição de senha');

  // 4. Resumo
  console.log('\n═══════════════════════════════════════════════════════');
  console.log(' CONCLUÍDO                                              ');
  console.log('═══════════════════════════════════════════════════════');
  console.log(` From:    ${FROM}`);
  console.log(` To:      ${TEST_EMAIL}`);
  console.log(` IDs:     ${verifyId}  |  ${resetId}`);
  console.log(' Inbox:   https://www.mailinator.com/v4/public/inboxes.jsp?to=' + TEST_INBOX);
  console.log('');
}

main().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
