import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { LinkButton, Logo, Notice } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { money, type Payment } from '@/lib/intake';

export const metadata: Metadata = { title: 'Pagamento' };

const UUID = /^[0-9a-f-]{36}$/;

const TEXT: Record<Payment['status'], { tone: 'info' | 'error' | 'success'; title: string; text: string }> = {
  approved: {
    tone: 'success',
    title: 'Pagamento aprovado!',
    text: 'A equipe já foi avisada e vai falar com você para combinar o início do acompanhamento.',
  },
  pending: {
    tone: 'info',
    title: 'Aguardando a confirmação',
    text: 'Pix e alguns cartões levam alguns instantes. Assim que o Mercado Pago confirmar, a equipe é avisada.',
  },
  rejected: {
    tone: 'error',
    title: 'O pagamento não foi aprovado',
    text: 'Nada foi cobrado. Você pode tentar de novo com outra forma de pagamento.',
  },
  cancelled: {
    tone: 'error',
    title: 'Pagamento cancelado',
    text: 'Nada foi cobrado. Você pode tentar de novo quando quiser.',
  },
  refunded: {
    tone: 'info',
    title: 'Pagamento devolvido',
    text: 'O valor foi estornado pelo Mercado Pago.',
  },
};

/** Where Mercado Pago sends the person back, with its payment_id */
export default async function PaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; payment_id?: string }>;
}) {
  await connection();
  const { id, payment_id } = await searchParams;
  let payment: Payment | null = null;
  if (id && UUID.test(id)) {
    try {
      payment = /^\d+$/.test(payment_id ?? '')
        ? await api<Payment>(`payment/${id}/check/`, { method: 'POST', body: { payment_id } })
        : await api<Payment>(`payment/${id}/`);
    } catch (error) {
      if (!(error instanceof ApiError)) {
        throw error;
      }
    }
  }
  const text = payment ? TEXT[payment.status] : null;

  return (
    <main className="min-h-dvh bg-navy-100/40">
      <div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
        <Link href="/" aria-label="Início">
          <Logo />
        </Link>
        {!payment || !text ? (
          <Notice tone="error">Pagamento não encontrado.</Notice>
        ) : (
          <section className="flex flex-col gap-3 rounded-2xl border border-navy-100 bg-white p-6">
            <Notice tone={text.tone}>{text.title}</Notice>
            <p className="text-gray-700">{text.text}</p>
            <p className="text-sm text-gray-600">
              {payment.title} · {money(payment.amount)}
            </p>
            {payment.status === 'pending' && (
              <LinkButton href={`/pagamento?id=${payment.id}`} variant="secondary" className="self-start">
                Atualizar
              </LinkButton>
            )}
            {(payment.status === 'rejected' || payment.status === 'cancelled') && (
              <LinkButton href={`/comecar/planos?servicos=${payment.services.join(',')}`} className="self-start">
                Tentar de novo
              </LinkButton>
            )}
          </section>
        )}
        <LinkButton href="/inicio" variant="secondary" className="self-start">
          Ir para o Meu Dia
        </LinkButton>
      </div>
    </main>
  );
}
