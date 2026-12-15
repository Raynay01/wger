import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ErrorFromQuery } from '@/components/ErrorFromQuery';
import { SendInvitation } from '@/components/SendInvitation';
import { Card, inputClass, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { professionalContext } from '@/lib/roles';
import type { Relationship } from '@/lib/types';
import { invitationMessage, whatsappUrl } from '@/lib/whatsapp';
import { InviteForm } from './InviteForm';

export const metadata: Metadata = { title: 'Convidar paciente' };

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ erro?: string; convite?: string; enviado?: string }> }) {
  const { erro, convite, enviado } = await searchParams;
  const { organizations, registrations } = await professionalContext();
  const disciplines = registrations.filter(r => r.status !== 'rejected').map(r => r.discipline);

  let link = '';
  let invited: Relationship | null = null;
  if (convite) {
    invited = await api<Relationship>(`care-relationship/${convite}/`);
    const h = await headers();
    const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`;
    link = `${origin}/convite/${invited.id}?token=${invited.invitation_token}`;
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Convidar paciente</h1>
      <ErrorFromQuery erro={erro} />

      {invited && (
        <Card title="Convite criado">
          {enviado && <Notice tone="success">Convite enviado por e-mail para {invited.invited_email}.</Notice>}
          <p className="mt-2 text-sm text-gray-700">
            {invited.invited_email ? (
              <>
                O paciente vê o convite ao entrar com o e-mail <strong>{invited.invited_email}</strong>.{' '}
              </>
            ) : (
              <>Convite por link: o paciente aceita abrindo o link abaixo, com qualquer conta. </>
            )}
            Mande o link pelo WhatsApp ou por e-mail.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={whatsappUrl('', invitationMessage(invited.discipline, link))}
              className="rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-white"
            >
              Enviar pelo WhatsApp
            </a>
            {invited.invited_email && (
              <SendInvitation relationship={invited} back={`/pro/pacientes/novo?convite=${invited.id}`} />
            )}
          </div>
          <input readOnly value={link} className={`${inputClass} mt-3 font-mono text-xs`} aria-label="Link do convite" />
        </Card>
      )}

      {organizations.length === 0 || disciplines.length === 0 ? (
        <Notice>Antes de convidar, crie a sua organização e informe o seu registro em Configurações.</Notice>
      ) : (
        <Card>
          <InviteForm organizations={organizations} disciplines={disciplines} />
        </Card>
      )}
    </div>
  );
}
