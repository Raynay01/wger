'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { parseServices } from '@/lib/intake';
import { REFRESH_COOKIE } from '@/lib/session';

/** Only Mercado Pago's own pages receive the person */
function checkoutAddress(value: unknown): string | null {
  try {
    const url = new URL(String(value));
    const host = url.hostname;
    const ours = host === 'mercadopago.com.br' || host.endsWith('.mercadopago.com.br') || host.endsWith('.mercadopago.com');
    return url.protocol === 'https:' && ours ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Starts the payment of the plan at Mercado Pago, at the server's price */
export async function payPlan(formData: FormData) {
  const services = parseServices(String(formData.get('servicos') ?? ''));
  const back = `/comecar/planos?servicos=${services.join(',')}`;
  if (!services.length) {
    redirect('/comecar');
  }
  if (!(await cookies()).get(REFRESH_COOKIE)) {
    redirect(`/entrar?next=${encodeURIComponent(back)}`);
  }

  let address: string | null = null;
  let problem = '';
  try {
    const result = await api<{ id: string; checkout_url: string }>('payment/', {
      method: 'POST',
      body: { services },
    });
    address = checkoutAddress(result.checkout_url);
    problem = address ? '' : 'O pagamento não pôde ser aberto. Tente de novo em instantes.';
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    const code = (error.data as { code?: string } | null)?.code;
    problem =
      code === 'team_review'
        ? 'A equipe vai conversar com você antes do pagamento, por causa de respostas da sua anamnese.'
        : code === 'payments_disabled'
          ? 'O pagamento online ainda não está disponível. Fale com a equipe.'
          : error.status === 429
            ? 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
            : 'O Mercado Pago não respondeu. Tente de novo em instantes.';
  }
  if (!address) {
    redirect(`${back}&erro=${encodeURIComponent(problem)}`);
  }
  redirect(address);
}
