import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/ui';
import { APP_NAME } from '@/lib/brand';
import { REFRESH_COOKIE } from '@/lib/session';
import { ConnectApp } from './ConnectApp';

export const metadata: Metadata = { title: 'Conectar o app' };

/**
 * The page the mobile app opens for "Entrar com a conta Google": after the
 * login on the site, it hands a login of its own to the app. The app's
 * ?state= comes back with it, so the app knows the answer is for its request.
 */
export default async function AppAuthPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state = '' } = await searchParams;
  const here = `/user/app-auth${state ? `?state=${encodeURIComponent(state)}` : ''}`;
  if (!(await cookies()).get(REFRESH_COOKIE)) {
    redirect(`/entrar?next=${encodeURIComponent(here)}`);
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-navy-900 px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-xl">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold">Conectar o app {APP_NAME}</h1>
        <p className="mt-2 text-sm text-gray-600">
          O app do celular vai entrar com a mesma conta deste site. Só continue se foi você que tocou em entrar no app
          agora.
        </p>
        <div className="mt-6">
          <ConnectApp state={state} />
        </div>
        <Link href="/inicio" className="mt-4 block text-center text-sm text-navy-700 underline">
          Agora não
        </Link>
      </div>
    </main>
  );
}
