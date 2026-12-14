import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Card, Empty } from '@/components/ui';
import { dateTime } from '@/lib/format';
import { SERVICES } from '@/lib/intake';
import { teamApi, type TriageItem } from '@/lib/triage';
import { TeamOnly } from './TeamOnly';

export const metadata: Metadata = { title: 'Anamneses recebidas' };

const SERVICE_NAMES = Object.fromEntries(SERVICES.map(s => [s.id, s.title]));

export default async function TriagePage() {
  const intakes = await teamApi<TriageItem[]>('intake-team/');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Anamneses recebidas</h1>
      {intakes === null ? (
        <TeamOnly />
      ) : (
        <Card>
          {intakes.length === 0 ? (
            <Empty title="Nenhuma anamnese ainda">Quando alguém enviar pela página Começar, ela aparece aqui.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-navy-100">
              {intakes.map(intake => (
                <li key={intake.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link href={`/pro/triagem/${intake.id}`} className="font-semibold underline">
                      {intake.person.name}
                    </Link>
                    <p className="text-sm text-gray-600">
                      {intake.services.map(s => SERVICE_NAMES[s]).join(' + ')} · {dateTime(intake.submitted_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {intake.warning_signs > 0 && <Badge tone="red">Sinais de alerta</Badge>}
                    {intake.documents > 0 && <Badge tone="gray">{intake.documents} arquivo(s)</Badge>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
