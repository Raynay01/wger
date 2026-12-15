import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { DownloadButton } from '@/components/plans/DownloadButton';
import { PhonePreview } from '@/components/plans/PhonePreview';
import { PlanCards } from '@/components/plans/PlanCards';
import { Logo } from '@/components/ui';
import { apkInfo, deviceOf } from '@/lib/apk';
import { APP_NAME } from '@/lib/brand';
import { planOptions } from '@/lib/plans';
import { REFRESH_COOKIE } from '@/lib/session';

const STEPS = [
  { title: 'Escolha o plano', text: 'Nutrição, treino, os dois juntos ou fisioterapia.' },
  { title: 'Responda a anamnese', text: 'Perguntas só da sua área, em poucos minutos. Tudo fica salvo.' },
  { title: 'O profissional monta', text: 'A equipe lê as suas respostas e prepara o acompanhamento.' },
  { title: 'Acompanhe no app', text: 'Treino, alimentação, exercícios e evolução no dia a dia.' },
];

const BENEFITS = [
  {
    title: 'Feito para você',
    text: 'Nada de planilha pronta: cada plano parte da sua anamnese, dos seus objetivos e da sua rotina.',
  },
  {
    title: 'Profissionais por perto',
    text: 'Converse pelo app, mande o que fez e receba ajustes conforme a sua evolução.',
  },
  {
    title: 'Tudo no mesmo lugar',
    text: 'O treino, a dieta e os exercícios de reabilitação do dia lado a lado, com vídeos e registros.',
  },
  {
    title: 'Você decide o que compartilhar',
    text: 'Cada profissional vê só o que você autorizar. Os seus dados de saúde ficam protegidos.',
  },
];

export default async function Home() {
  if ((await cookies()).get(REFRESH_COOKIE)) {
    redirect('/inicio');
  }
  await connection();
  const [options, apk, agent] = await Promise.all([
    planOptions(),
    apkInfo(),
    headers().then(h => h.get('user-agent') || ''),
  ]);
  const device = deviceOf(agent);

  return (
    <main className="min-h-dvh overflow-x-hidden bg-navy-950 text-white">
      {/* Hero: the download button is on the first screen */}
      <section className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_80%_-10%,rgba(57,255,136,0.18),transparent),radial-gradient(40rem_30rem_at_-10%_30%,rgba(125,211,252,0.12),transparent)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-6 sm:px-8 lg:pb-24">
          <header className="flex items-center justify-between gap-4">
            <Logo dark />
            <nav className="flex items-center gap-1 text-sm sm:gap-2">
              <a href="#planos" className="hidden rounded-xl px-3 py-2 text-navy-100 hover:text-white sm:inline">
                Planos
              </a>
              <a href="#como-funciona" className="hidden rounded-xl px-3 py-2 text-navy-100 hover:text-white sm:inline">
                Como funciona
              </a>
              <Link
                href="/entrar"
                className="rounded-xl border border-white/20 px-4 py-2 font-semibold text-white transition hover:border-white/50"
              >
                Entrar
              </Link>
            </nav>
          </header>

          <div className="mt-10 grid items-center gap-12 lg:mt-16 lg:grid-cols-[1.15fr_1fr]">
            <div className="rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-neon-500">
                <span className="size-1.5 rounded-full bg-neon-500" />
                Acompanhamento profissional
              </p>
              <h1 className="mt-5 text-[2.6rem] font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
                Treino, nutrição e fisioterapia{' '}
                <span className="bg-gradient-to-r from-neon-500 to-sky-300 bg-clip-text text-transparent">
                  feitos para você.
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-100/85">
                No {APP_NAME}, profissionais acompanham você de perto: avaliam, prescrevem e ajustam o seu plano
                conforme a sua evolução, tudo no app.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <DownloadButton device={device} apk={apk !== null} />
                <Link
                  href="/comecar"
                  className="inline-flex items-center justify-center rounded-2xl border border-white/20 px-6 py-4 font-semibold text-white transition hover:border-white/50 hover:bg-white/5"
                >
                  Usar no navegador
                </Link>
              </div>
              <p className="mt-4 text-sm text-navy-100/60">
                Já é paciente?{' '}
                <Link href="/entrar" className="font-semibold text-white underline-offset-4 hover:underline">
                  Entre na sua conta
                </Link>
              </p>
            </div>
            <PhonePreview />
          </div>
        </div>
      </section>

      {/* The four plans */}
      <section id="planos" className="scroll-mt-6 border-t border-white/5 bg-navy-900/40">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neon-500">Planos</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Com o que você quer cuidar?</h2>
            <p className="mt-3 text-navy-100/80">
              Escolha o acompanhamento, responda uma anamnese curta da sua área e a equipe monta o seu plano.
            </p>
          </div>
          <div className="mt-10">
            {options.length > 0 ? (
              <PlanCards options={options} />
            ) : (
              <p className="rounded-2xl border border-white/10 p-6 text-navy-100/80">
                Os planos não puderam ser carregados agora.{' '}
                <Link href="/comecar" className="font-semibold text-white underline">
                  Tente pela página de planos
                </Link>
                .
              </p>
            )}
          </div>
          <p className="mt-6 text-sm text-navy-100/60">
            Valores mensais de referência. O formato e a frequência dos atendimentos são combinados com o profissional.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="scroll-mt-6">
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neon-500">Como funciona</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Do primeiro passo ao resultado</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                <span className="grid size-10 place-items-center rounded-xl bg-neon-500 font-bold text-navy-950">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-navy-100/75">{step.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-16 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {BENEFITS.map(benefit => (
              <div key={benefit.title} className="flex gap-4">
                <span aria-hidden className="mt-1 h-10 w-1 shrink-0 rounded-full bg-gradient-to-b from-neon-500 to-sky-300" />
                <div>
                  <h3 className="text-lg font-bold">{benefit.title}</h3>
                  <p className="mt-1 leading-relaxed text-navy-100/75">{benefit.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing call */}
      <section className="px-5 pb-16 sm:px-8">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-neon-500 to-neon-700 px-6 py-12 text-navy-950 sm:px-12">
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-white/25 blur-3xl" />
          <h2 className="relative max-w-xl text-3xl font-extrabold tracking-tight sm:text-4xl">
            Comece hoje o seu acompanhamento.
          </h2>
          <p className="relative mt-3 max-w-xl text-navy-900/80">
            Escolha o plano e responda a anamnese. A equipe entra em contato para combinar o início.
          </p>
          <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/comecar"
              className="inline-flex items-center justify-center rounded-2xl bg-navy-950 px-6 py-4 font-bold text-white transition hover:bg-navy-800"
            >
              Escolher o meu plano
            </Link>
            <Link
              href="/baixar"
              className="inline-flex items-center justify-center rounded-2xl border border-navy-950/30 px-6 py-4 font-semibold transition hover:bg-white/20"
            >
              Baixar o app
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-8 text-xs text-navy-100/60 sm:px-8">
          <span>Código-fonte disponível sob a licença AGPL-3.0, baseado no projeto wger.</span>
          <Link className="underline" href="/baixar">
            Baixar o app
          </Link>
          <Link className="underline" href="/privacidade">
            Política de privacidade
          </Link>
          <Link className="underline" href="/termos">
            Termos de uso
          </Link>
          <Link className="underline" href="/excluir-conta">
            Excluir a conta
          </Link>
        </div>
      </footer>
    </main>
  );
}
