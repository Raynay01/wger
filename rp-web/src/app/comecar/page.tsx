import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Logo } from '@/components/ui';
import { APP_NAME } from '@/lib/brand';
import { planOptions } from '@/lib/plans';
import { PlanChooser } from './PlanChooser';

export const metadata: Metadata = { title: 'Escolha o seu plano' };

/** Where a new person starts: the plan, then the anamnesis of its services */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  await connection();
  const [{ plano }, options] = await Promise.all([searchParams, planOptions()]);

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-navy-950 text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50rem_25rem_at_90%_-10%,rgba(57,255,136,0.14),transparent)]"
      />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-5 py-6 sm:px-8 sm:py-10">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="Início">
            <Logo dark />
          </Link>
          <Link href="/entrar" className="text-sm font-semibold text-navy-100 hover:text-white">
            Já tenho conta
          </Link>
        </header>
        <div className="rise max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neon-500">Passo 1 de 2</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">Com o que você quer cuidar?</h1>
          <p className="mt-3 text-navy-100/80">
            Escolha o plano. Em seguida, uma anamnese curta para os profissionais do {APP_NAME} conhecerem você. Dá
            para parar e continuar depois: tudo fica salvo.
          </p>
        </div>
        {options.length > 0 ? (
          <PlanChooser options={options} initial={plano ?? null} />
        ) : (
          <p className="rounded-2xl border border-white/10 p-6 text-navy-100/80">
            Os planos não puderam ser carregados agora. Tente de novo em alguns instantes.
          </p>
        )}
      </div>
    </main>
  );
}
