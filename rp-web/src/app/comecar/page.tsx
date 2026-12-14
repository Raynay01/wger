import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/ui';
import { APP_NAME } from '@/lib/brand';
import { ServicePicker } from './ServicePicker';

export const metadata: Metadata = { title: 'Começar' };

/** Where a new person starts: choosing what they want to be followed in */
export default function StartPage() {
  return (
    <main className="min-h-dvh bg-navy-900 text-white">
      <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-10">
        <Link href="/" aria-label="Início">
          <Logo dark />
        </Link>
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Com o que você quer cuidar?</h1>
          <p className="mt-3 text-navy-100">
            Escolha um ou mais serviços. Depois, uma anamnese rápida para os profissionais do {APP_NAME} conhecerem
            você e montarem o seu acompanhamento.
          </p>
        </div>
        <ServicePicker />
      </div>
    </main>
  );
}
