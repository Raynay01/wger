import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/ui';
import { api } from '@/lib/api';
import { type Form, type Intake, parseServices } from '@/lib/intake';
import { REFRESH_COOKIE } from '@/lib/session';
import { IntakeWizard } from './IntakeWizard';

export const metadata: Metadata = { title: 'Anamnese' };

export default async function IntakePage({ searchParams }: { searchParams: Promise<{ servicos?: string }> }) {
  const services = parseServices((await searchParams).servicos);
  if (!services.length) {
    redirect('/comecar');
  }
  // The answers are kept in the person's account, so they log in first
  if (!(await cookies()).get(REFRESH_COOKIE)) {
    redirect(`/entrar?${new URLSearchParams({ next: `/comecar/anamnese?servicos=${services.join(',')}` })}`);
  }
  // Continues the intake in progress, with the services chosen now
  const intake = await api<Intake>('intake/', { method: 'POST', body: { services } });
  const form = await api<Form>('intake-form/', { query: { services: intake.services.join(',') } });

  return (
    <main className="min-h-dvh bg-navy-100/40">
      <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="Início">
            <Logo />
          </Link>
          <Link href="/comecar" className="text-sm font-medium text-navy-700 underline">
            Trocar serviços
          </Link>
        </header>
        <p className="text-sm text-gray-600">
          Anamnese de {services.map(s => form.labels[s]).join(' + ')}. As respostas são salvas sozinhas: pode parar e
          continuar depois.
        </p>
        <IntakeWizard form={form} intake={intake} />
      </div>
    </main>
  );
}
