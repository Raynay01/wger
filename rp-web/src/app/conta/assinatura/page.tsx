import type { Metadata } from 'next';
import { startSubscription } from '@/app/conta/actions';
import { Button, Card, LinkButton, Notice } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { date } from '@/lib/format';
import { money, type Payment } from '@/lib/intake';
import { daysLeft, subscriptionStatus, type Subscription } from '@/lib/subscription';

export const metadata: Metadata = { title: 'Assinatura profissional' };

const UUID = /^[0-9a-f-]{36}$/;

/** Reads the payment Mercado Pago sends the professional back with */
async function returnedPayment(id?: string, providerId?: string): Promise<Payment | null> {
  if (!id || !UUID.test(id)) {
    return null;
  }
  try {
    return /^\d+$/.test(providerId ?? '')
      ? await api<Payment>(`payment/${id}/check/`, { method: 'POST', body: { payment_id: providerId } })
      : await api<Payment>(`payment/${id}/`);
  } catch (error) {
    if (error instanceof ApiError) {
      return null;
    }
    throw error;
  }
}

function StateText({ status }: { status: Subscription }) {
  switch (status.state) {
    case 'exempt':
      return <Notice tone="success">Sua conta é isenta: a área profissional fica liberada sem mensalidade.</Notice>;
    case 'active':
      return <Notice tone="success">Assinatura ativa até {date(status.paid_until)}.</Notice>;
    case 'trial': {
      const days = daysLeft(status.trial_ends);
      return (
        <Notice>
          Teste grátis: {days === 1 ? 'falta 1 dia' : `faltam ${days} dias`} (até {date(status.trial_ends)}).
        </Notice>
      );
    }
    case 'expired':
      return (
        <Notice tone="error">
          Seu período terminou. Assine para voltar a usar a área profissional. Os dados dos seus pacientes continuam guardados.
        </Notice>
      );
    default:
      return <Notice>A assinatura é só para profissionais. Na sua conta, nada muda.</Notice>;
  }
}

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<{ id?: string; payment_id?: string; erro?: string }> }) {
  const { id, payment_id, erro } = await searchParams;
  // The payment is read first: an approved one already opens the month below
  const payment = await returnedPayment(id, payment_id);
  const status = await subscriptionStatus();
  const professional = status.state !== 'not_required';
  const canPay = professional && status.state !== 'exempt';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Assinatura profissional</h1>
        <p className="text-sm text-gray-600">Para personal trainers, fisioterapeutas e nutricionistas que acompanham pacientes no ALMOVA.</p>
      </div>
      {erro && <Notice tone="error">{erro}</Notice>}
      {payment?.status === 'approved' && <Notice tone="success">Pagamento aprovado. Obrigado!</Notice>}
      {payment?.status === 'pending' && (
        <Notice>
          Aguardando a confirmação do Mercado Pago. Pix leva alguns instantes.{' '}
          <a href={`/conta/assinatura?id=${payment.id}`} className="font-semibold underline">
            Atualizar
          </a>
        </Notice>
      )}
      {(payment?.status === 'rejected' || payment?.status === 'cancelled') && (
        <Notice tone="error">O pagamento não foi aprovado e nada foi cobrado. Você pode tentar de novo.</Notice>
      )}
      <StateText status={status} />
      {canPay && (
        <Card title={`${money(status.price)} por mês`}>
          <div className="flex flex-col gap-4 text-sm">
            <ul className="list-disc pl-5 text-gray-700">
              <li>Pacientes, prescrições de treino, fisioterapia e dieta</li>
              <li>Mensagens, agenda, vídeos da equipe e anamneses</li>
              <li>Sem fidelidade: cada pagamento libera 30 dias</li>
            </ul>
            {status.state === 'trial' && <p className="text-gray-600">Pagando agora, os 30 dias contam depois do fim do teste grátis.</p>}
            {status.state === 'active' && <p className="text-gray-600">Pagando agora, os 30 dias contam depois de {date(status.paid_until)}.</p>}
            {status.payments ? (
              <form action={startSubscription}>
                <Button type="submit">Assinar com Pix ou cartão</Button>
              </form>
            ) : (
              <Notice>O pagamento online ainda não está ligado. Fale com a equipe do ALMOVA.</Notice>
            )}
            <p className="text-xs text-gray-500">O pagamento é feito na página do Mercado Pago. O ALMOVA não recebe os dados do seu cartão.</p>
          </div>
        </Card>
      )}
      {professional && status.state !== 'expired' && (
        <LinkButton href="/pro" variant="secondary" className="self-start">
          Ir para a área profissional
        </LinkButton>
      )}
    </div>
  );
}
