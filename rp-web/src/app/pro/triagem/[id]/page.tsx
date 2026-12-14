import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { SERVICES } from '@/lib/intake';
import { teamApi, type TriageDetail } from '@/lib/triage';
import { TeamOnly } from '../TeamOnly';

export const metadata: Metadata = { title: 'Anamnese' };

const SERVICE_NAMES = Object.fromEntries(SERVICES.map(s => [s.id, s.title]));

export default async function TriageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    notFound();
  }
  const intake = await teamApi<TriageDetail>(`intake-team/${id}/`);
  if (intake === null) {
    return <TeamOnly />;
  }
  const urgent = intake.warning_signs.some(s => s.level === 'urgent');
  const phone = intake.person.whatsapp.replace(/\D/g, '');

  return (
    <div className="flex flex-col gap-6">
      <Link href="/pro/triagem" className="text-sm text-navy-700 underline">
        ← Anamneses recebidas
      </Link>
      <header>
        <h1 className="text-2xl font-bold">{intake.person.name}</h1>
        <p className="text-sm text-gray-600">
          {intake.services.map(s => SERVICE_NAMES[s]).join(' + ')} · enviada em {dateTime(intake.submitted_at)}
        </p>
        <p className="mt-1 text-sm">
          {intake.person.email}
          {phone && (
            <>
              {' · '}
              <a
                href={`https://wa.me/${phone.length <= 11 ? `55${phone}` : phone}`}
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                WhatsApp {intake.person.whatsapp}
              </a>
            </>
          )}
        </p>
      </header>

      {intake.warning_signs.length > 0 && (
        <div
          role="alert"
          className={`rounded-2xl border p-4 text-sm ${urgent ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}
        >
          <p className="font-semibold">Sinais de alerta informados</p>
          <ul className="mt-1 list-disc pl-5">
            {[...new Set(intake.warning_signs.map(s => s.text))].map(text => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      )}

      {intake.summary.length > 0 && (
        <Card title="Resumo">
          <dl className="flex flex-col gap-2 text-sm">
            {intake.summary.map(item => (
              <div key={item.question}>
                <dt className="text-gray-500">{item.question}</dt>
                <dd className="font-medium">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {intake.documents.length > 0 && (
        <Card title="Arquivos">
          <ul className="flex flex-col gap-1 text-sm">
            {intake.documents.map(document => (
              <li key={document.id}>
                <a href={`/api/anamnese/documento/${document.id}`} target="_blank" rel="noreferrer" className="underline">
                  {document.kind === 'pdf' ? '📄' : '🖼️'} {document.name}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {intake.report.map(section => (
        <Card key={section.id} title={section.title}>
          <dl className="flex flex-col gap-2 text-sm">
            {section.items.map(item => (
              <div key={item.id}>
                <dt className="text-gray-500">{item.question}</dt>
                <dd className="whitespace-pre-line">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ))}
    </div>
  );
}
