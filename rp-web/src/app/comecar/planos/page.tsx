import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Button, LinkButton, Logo, Notice } from '@/components/ui';
import { APP_NAME } from '@/lib/brand';
import { money, type Offer, parseServices, SERVICES } from '@/lib/intake';
import { apiUrl } from '@/lib/session';
import { payPlan } from './actions';

export const metadata: Metadata = { title: 'Planos' };

/** The plans are public: read without the person's session */
async function offerFor(services: string[]): Promise<Offer | null> {
  const url = new URL(`${apiUrl()}/api/v2/intake-offer/`);
  url.searchParams.set('services', services.join(','));
  const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' }).catch(() => null);
  return response?.ok ? response.json() : null;
}

/** wa.me wants the number with the country code and digits only */
function whatsappLink(number: string, text: string): string {
  const digits = number.replace(/\D/g, '');
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}?${new URLSearchParams({ text })}`;
}

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ servicos?: string; enviado?: string; erro?: string }>;
}) {
  await connection();
  const { servicos, enviado, erro } = await searchParams;
  const services = parseServices(servicos);
  const chosen = services.length ? services : SERVICES.map(s => s.id);
  const offer = await offerFor(chosen);
  const names = SERVICES.filter(s => chosen.includes(s.id)).map(s => s.title);
  const discount = Number(offer?.discount_percent ?? 0);
  const message = `Olá! Enviei a anamnese de ${names.join(' + ')} pelo ${APP_NAME} e quero conversar sobre o plano.`;

  return (
    <main className="min-h-dvh bg-navy-100/40">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        <Link href="/" aria-label="Início">
          <Logo />
        </Link>

        {enviado && (
          <Notice tone="success">
            Anamnese enviada! A equipe vai ler as suas respostas e entrar em contato para combinar o início.
          </Notice>
        )}

        <header>
          <h1 className="text-3xl font-bold text-navy-900">{enviado ? 'O seu plano' : 'Planos'}</h1>
          <p className="mt-1 text-gray-600">
            Valores mensais de referência. Na conversa, a equipe confirma com você o formato e a frequência dos
            atendimentos.
          </p>
        </header>

        {!offer || !offer.plans.length ? (
          <Notice>Os valores estão sendo definidos. A equipe passa as condições na conversa.</Notice>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {offer.plans.map(plan => (
                <section key={plan.service} className="flex flex-col gap-2 rounded-2xl border border-navy-100 bg-white p-5">
                  <h2 className="text-lg font-bold text-navy-900">{plan.name}</h2>
                  <p className="text-2xl font-bold text-navy-900">
                    {money(plan.monthly_price)}
                    <span className="text-sm font-normal text-gray-500"> /mês</span>
                  </p>
                  <p className="whitespace-pre-line text-sm text-gray-700">{plan.scope}</p>
                </section>
              ))}
            </div>
            {offer.plans.length > 1 && (
              <section className="rounded-2xl bg-navy-900 p-5 text-white">
                <p className="text-sm text-navy-100">Juntos{discount > 0 ? `, com ${discount}% de desconto` : ''}</p>
                <p className="text-3xl font-bold">
                  {discount > 0 && (
                    <span className="mr-2 text-lg font-normal text-navy-100 line-through">{money(offer.total)}</span>
                  )}
                  {money(offer.total_with_discount)}
                  <span className="text-sm font-normal text-navy-100"> /mês</span>
                </p>
              </section>
            )}
          </>
        )}

        {erro && <Notice tone="error">{erro}</Notice>}

        {offer?.payments && offer.plans.length > 0 && (
          <form action={payPlan} className="flex flex-col gap-2 rounded-2xl border border-navy-100 bg-white p-5">
            <input type="hidden" name="servicos" value={chosen.join(',')} />
            <h2 className="font-semibold text-navy-900">Pagar a primeira mensalidade</h2>
            <p className="text-sm text-gray-600">
              {money(offer.total_with_discount)} pelo Mercado Pago, com Pix ou cartão. Os dados do pagamento ficam com o
              Mercado Pago: o {APP_NAME} não vê nem guarda o número do cartão.
            </p>
            <Button type="submit" className="self-start">
              Pagar com Mercado Pago
            </Button>
          </form>
        )}

        {offer?.contacts.length ? (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold text-navy-900">{offer.payments ? 'Prefere conversar antes?' : 'Fale com a equipe'}</h2>
            <div className="flex flex-wrap gap-2">
              {offer.contacts.map(contact => (
                <a
                  key={contact.whatsapp}
                  href={whatsappLink(contact.whatsapp, message)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-neon-500 px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-neon-600"
                >
                  WhatsApp: {contact.name}
                </a>
              ))}
            </div>
          </section>
        ) : null}

        {!enviado && (
          <LinkButton href="/comecar" className="self-start">
            Começar a anamnese
          </LinkButton>
        )}
        <p className="text-xs text-gray-500">
          A mensalidade não inclui sessões sem limite: o número de atendimentos é combinado com o profissional. O
          {` ${APP_NAME}`} não substitui atendimento de urgência.
        </p>
      </div>
    </main>
  );
}
