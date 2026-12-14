import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { Logo, Notice } from '@/components/ui';
import { apkInfo, type ApkInfo, deviceOf } from '@/lib/apk';
import { APP_NAME } from '@/lib/brand';

export const metadata: Metadata = { title: 'Baixar o app' };

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-neon-500 text-sm font-bold text-navy-900">
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

function Android({ apk, highlighted }: { apk: ApkInfo | null; highlighted: boolean }) {
  const size = apk ? `${Math.round(apk.size / 1048576)} MB` : '';
  const date = apk ? apk.updated.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
  return (
    <section
      id="android"
      className={`rounded-2xl border bg-white p-6 ${highlighted ? 'border-neon-500 ring-2 ring-neon-500' : 'border-navy-100'}`}
    >
      <h2 className="text-xl font-bold">Android</h2>
      {apk ? (
        <>
          <p className="mt-1 text-sm text-gray-600">
            O app completo, que também funciona sem internet. Versão de {date}, {size}.
          </p>
          <a
            href="/baixar/android"
            className="mt-4 flex items-center justify-center rounded-xl bg-navy-900 px-4 py-3 font-semibold text-white hover:bg-navy-700"
          >
            Baixar o app para Android
          </a>
          <ol className="mt-5 flex flex-col gap-3 text-sm">
            <Step n={1}>Toque em <strong>Baixar o app para Android</strong> e espere o download terminar.</Step>
            <Step n={2}>
              Abra o arquivo <strong>ALMOVA.apk</strong> (na notificação ou na pasta Downloads).
            </Step>
            <Step n={3}>
              Se o celular pedir, permita <strong>instalar apps desta fonte</strong> para o navegador ou o gerenciador
              de arquivos. Ele avisa porque o app não veio da Play Store.
            </Step>
            <Step n={4}>
              Toque em <strong>Instalar</strong>, abra o {APP_NAME} e entre com a sua conta Google.
            </Step>
          </ol>
          <p className="mt-4 text-xs text-gray-500">
            Para atualizar, baixe e instale de novo por esta página: os seus dados continuam na conta.
          </p>
        </>
      ) : (
        <Notice>
          O app para Android ainda está sendo preparado. Enquanto isso, instale o site como app: no Chrome, menu ⋮ &gt;
          Instalar app.
        </Notice>
      )}
    </section>
  );
}

function Iphone({ highlighted }: { highlighted: boolean }) {
  return (
    <section
      id="iphone"
      className={`rounded-2xl border bg-white p-6 ${highlighted ? 'border-neon-500 ring-2 ring-neon-500' : 'border-navy-100'}`}
    >
      <h2 className="text-xl font-bold">iPhone</h2>
      <p className="mt-1 text-sm text-gray-600">
        O app para iPhone ainda não está na App Store. Até lá, o {APP_NAME} instala direto pelo site e fica na tela
        inicial como um app.
      </p>
      <ol className="mt-5 flex flex-col gap-3 text-sm">
        <Step n={1}>
          Abra esta página no <strong>Safari</strong> (outros navegadores do iPhone não instalam).
        </Step>
        <Step n={2}>
          Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).
        </Step>
        <Step n={3}>
          Toque em <strong>Adicionar à Tela de Início</strong> e depois em <strong>Adicionar</strong>.
        </Step>
        <Step n={4}>
          Abra o {APP_NAME} pelo ícone e entre com a sua conta Google.
        </Step>
      </ol>
    </section>
  );
}

/** Where patients and professionals get the app on the phone, without a store */
export default async function DownloadPage() {
  const requestHeaders = await headers();
  const device = deviceOf(requestHeaders.get('user-agent') ?? '');
  const apk = await apkInfo();
  const host = requestHeaders.get('host') ?? '';

  return (
    <main className="min-h-dvh bg-[#f6f8fb]">
      <header className="bg-navy-900 px-6 py-5">
        <div className="mx-auto max-w-3xl">
          <Link href="/" aria-label="Início">
            <Logo dark />
          </Link>
        </div>
      </header>
      <div className="mx-auto flex max-w-3xl flex-col gap-5 px-6 py-10 text-navy-900">
        <h1 className="text-3xl font-bold">Baixar o app {APP_NAME}</h1>
        {device === 'computer' && (
          <Notice>
            Abra esta página no celular: <strong>{host}/baixar</strong>
          </Notice>
        )}
        {device === 'iphone' ? (
          <>
            <Iphone highlighted />
            <Android apk={apk} highlighted={false} />
          </>
        ) : (
          <>
            <Android apk={apk} highlighted={device === 'android'} />
            <Iphone highlighted={false} />
          </>
        )}
        <p className="text-sm text-gray-600">
          Já tem o app? <Link className="underline" href="/entrar">Entre pelo site</Link> para ver o seu dia no
          computador.
        </p>
      </div>
    </main>
  );
}
