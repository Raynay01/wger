'use server';

import { redirect } from 'next/navigation';
import { accountApi } from '@/lib/account';
import { api, ApiError } from '@/lib/api';

function back(params: Record<string, string>): never {
  redirect(`/conta/seguranca?${new URLSearchParams(params)}`);
}

/** Turns on the authenticator app with the first code it shows */
export async function activateTotp(formData: FormData) {
  const code = String(formData.get('code') ?? '').replace(/\s/g, '');
  const password = String(formData.get('password') ?? '');

  // Accounts with a password confirm it first; Google-only accounts don't need to
  if (password) {
    const reauth = await accountApi('auth/reauthenticate', { method: 'POST', body: { password } });
    if (reauth.status !== 200) {
      back({ erro: reauth.json?.errors?.[0]?.message || 'Senha incorreta.' });
    }
  }
  const result = await accountApi('account/authenticators/totp', { method: 'POST', body: { code } });
  if (result.status === 401 && result.json?.data?.flows?.some((f: any) => f.id === 'reauthenticate')) {
    back({ erro: 'Confirme a sua senha junto com o código.', senha: '1' });
  }
  if (result.status !== 200) {
    back({ erro: result.json?.errors?.[0]?.message || 'Código incorreto. Confira o horário do celular e tente de novo.' });
  }
  back({ ativada: '1' });
}

/** Notices the user wants, by email and on the phone: new messages, published plans, appointments */
export async function saveNotices(formData: FormData) {
  const body: Record<string, boolean> = {};
  for (const channel of ['email', 'push']) {
    for (const kind of ['messages', 'prescriptions', 'appointments']) {
      body[`${channel}_${kind}`] = formData.get(`${channel}_${kind}`) === 'on';
    }
  }
  await api('care/notices/', { method: 'PATCH', body });
  redirect('/conta/avisos?salvo=1');
}

/** Starts the checkout of one month of the professional area at Mercado Pago */
export async function startSubscription() {
  let url: string;
  try {
    ({ checkout_url: url } = await api<{ checkout_url: string }>('care/subscription/', { method: 'POST' }));
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    const reason = error.status === 503 ? 'O pagamento online ainda não está ligado.' : 'Não foi possível abrir o pagamento agora. Tente de novo.';
    redirect(`/conta/assinatura?${new URLSearchParams({ erro: reason })}`);
  }
  redirect(url);
}
