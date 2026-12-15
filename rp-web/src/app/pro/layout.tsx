import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { Notice } from '@/components/ui';
import type { MfaStatus } from '@/lib/account';
import { api } from '@/lib/api';
import { daysLeft, subscriptionStatus } from '@/lib/subscription';

export default async function ProfessionalLayout({ children }: { children: React.ReactNode }) {
  // Without two-step verification the API only answers the setup (organization,
  // registration); the other pages send the professional to the security page
  const [{ required }, subscription] = await Promise.all([api<MfaStatus>('care/mfa/'), subscriptionStatus()]);
  if (subscription.state === 'expired') {
    redirect('/conta/assinatura');
  }
  const trialDays = subscription.state === 'trial' ? daysLeft(subscription.trial_ends) : null;
  const [unread, videos] = required
    ? [{} as Record<string, number>, { count: 0 }]
    : await Promise.all([
        api<Record<string, number>>('care-message/unread/', { query: { role: 'professional' } }),
        api<{ count: number }>('care-message/videos/', { query: { limit: 1 } }),
      ]);
  return (
    <AppShell
      area="Área profissional"
      nav={[
        { href: '/pro', label: 'Pacientes' },
        { href: '/pro/agenda', label: 'Agenda' },
        { href: '/pro/mensagens', label: 'Mensagens', badge: Object.values(unread).reduce((a, b) => a + b, 0) },
        { href: '/pro/videos', label: 'Vídeos', badge: videos.count, badgeLabel: 'para revisar' },
        { href: '/pro/pacientes/novo', label: 'Convidar' },
        { href: '/pro/exercicios', label: 'Exercícios' },
        { href: '/pro/alimentos', label: 'Alimentos' },
        { href: '/pro/alertas', label: 'Alertas de dor' },
        { href: '/pro/triagem', label: 'Anamneses' },
        { href: '/pro/configurar', label: 'Configurações' },
        { href: '/conta/seguranca', label: 'Conta' },
      ]}
      switchTo={{ href: '/app', label: 'Meu Dia' }}
    >
      {required && (
        <div className="mb-6">
          <Notice tone="error">
            Para acessar os dados dos pacientes, ative a verificação em duas etapas.{' '}
            <Link href="/conta/seguranca" className="font-semibold underline">
              Ativar agora
            </Link>
          </Notice>
        </div>
      )}
      {trialDays !== null && trialDays <= 7 && (
        <div className="mb-6">
          <Notice>
            Teste grátis: {trialDays === 1 ? 'falta 1 dia' : `faltam ${trialDays} dias`}.{' '}
            <Link href="/conta/assinatura" className="font-semibold underline">
              Ver assinatura
            </Link>
          </Notice>
        </div>
      )}
      {children}
    </AppShell>
  );
}
