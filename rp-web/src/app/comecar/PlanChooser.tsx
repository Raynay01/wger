'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { lookOf, PlanIcon, reais } from '@/components/plans/PlanVisual';
import { SERVICES } from '@/lib/intake';
import type { PlanOption } from '@/lib/plans';

function minutesFor(option: PlanOption): number {
  const minutes = SERVICES.filter(s => option.services.includes(s.id)).reduce((sum, s) => sum + s.minutes, 0);
  // Shared questions are asked once, so a combination takes less than the sum
  return option.services.length > 1 ? Math.round(minutes * 0.8) : minutes;
}

function Price({ option, large = false }: { option: PlanOption; large?: boolean }) {
  const discounted = Number(option.discount_percent) > 0;
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      {discounted && <span className="text-sm text-navy-100/60 line-through">{reais(option.monthly_price)}</span>}
      <span className={`${large ? 'text-3xl' : 'text-xl'} font-bold text-white`}>
        {reais(option.monthly_price_with_discount)}
      </span>
      <span className="text-sm text-navy-100/70">/mês</span>
      {discounted && (
        <span className="rounded-full bg-neon-500/15 px-2 py-0.5 text-xs font-semibold text-neon-500">
          {Number(option.discount_percent).toLocaleString('pt-BR')}% de desconto
        </span>
      )}
    </span>
  );
}

function Details({ option }: { option: PlanOption }) {
  const look = lookOf(option.services);
  return (
    <div className="rise flex flex-col gap-5" key={option.key}>
      {option.description && <p className="leading-relaxed text-navy-100/90">{option.description}</p>}
      {option.benefits.length > 0 && (
        <ul className="grid gap-2.5">
          {option.benefits.map(benefit => (
            <li key={benefit} className="flex gap-3 text-sm text-white">
              <svg viewBox="0 0 20 20" aria-hidden className={`mt-0.5 size-5 shrink-0 ${look.accent}`} fill="currentColor">
                <path d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" />
              </svg>
              {benefit}
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <Price option={option} large />
        {option.conditions && <p className="mt-1 text-sm text-navy-100/70">{option.conditions}</p>}
      </div>
    </div>
  );
}

/**
 * The first step for a new person: one of the plans, its presentation and the
 * way on to the anamnesis of its services (login first when needed)
 */
export function PlanChooser({ options, initial }: { options: PlanOption[]; initial: string | null }) {
  const router = useRouter();
  const [key, setKey] = useState<string | null>(
    options.some(o => o.key === initial) ? initial : null,
  );
  const chosen = options.find(o => o.key === key) ?? null;

  // A plan picked on the home page may sit below the fold on the phone
  useEffect(() => {
    if (initial && window.matchMedia('(max-width: 1023px)').matches) {
      document.getElementById(`plano-${initial}`)?.scrollIntoView({ block: 'center' });
    }
  }, [initial]);

  function next() {
    if (chosen) {
      router.push(`/comecar/anamnese?servicos=${chosen.services.join(',')}`);
    }
  }

  return (
    <div className="grid gap-8 pb-28 lg:grid-cols-[1.2fr_1fr] lg:pb-0">
      <div role="radiogroup" aria-label="Planos" className="grid gap-3 sm:grid-cols-2">
        {options.map((option, index) => {
          const look = lookOf(option.services);
          const selected = option.key === key;
          return (
            <div
              key={option.key}
              id={`plano-${option.key}`}
              className="rise flex scroll-mt-6 flex-col"
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setKey(option.key)}
                className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border p-5 text-left transition duration-300 ${
                  selected
                    ? `border-transparent bg-navy-800 ring-2 ${look.ring}`
                    : 'border-white/10 bg-navy-900/70 hover:-translate-y-0.5 hover:border-white/30'
                }`}
              >
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-gradient-to-br ${look.soft} to-transparent blur-2xl transition duration-500 ${selected ? 'scale-150' : ''}`}
                />
                <span className="flex items-start justify-between gap-3">
                  <span className={`grid size-12 place-items-center rounded-2xl bg-white/5 ${look.accent}`}>
                    <PlanIcon services={option.services} className="size-8" />
                  </span>
                  {option.highlight ? (
                    <span className="rounded-full bg-neon-500 px-2.5 py-1 text-[11px] font-bold text-navy-950">
                      Mais completo
                    </span>
                  ) : (
                    <span
                      aria-hidden
                      className={`grid size-6 place-items-center rounded-full border-2 text-xs font-bold transition ${
                        selected ? 'border-neon-500 bg-neon-500 text-navy-950' : 'border-white/30 text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  )}
                </span>
                <span className="mt-4 text-lg font-bold text-white">{option.title}</span>
                <span className="mt-1 text-sm leading-relaxed text-navy-100/75">{option.tagline}</span>
                <span className="mt-auto pt-4">
                  <Price option={option} />
                </span>
              </button>
              {/* On the phone the presentation opens right under the card */}
              {selected && (
                <div className="mt-3 rounded-3xl border border-white/10 bg-navy-900 p-5 lg:hidden">
                  <Details option={option} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-8 rounded-3xl border border-white/10 bg-navy-900 p-7">
          {chosen ? (
            <>
              <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${lookOf(chosen.services).accent}`}>
                {lookOf(chosen.services).label}
              </p>
              <h2 className="mb-5 mt-1 text-2xl font-bold text-white">{chosen.title}</h2>
              <Details option={chosen} />
              <button
                type="button"
                onClick={next}
                className="mt-6 w-full rounded-2xl bg-neon-500 px-5 py-4 font-bold text-navy-950 transition hover:bg-neon-600"
              >
                Continuar · anamnese de cerca de {minutesFor(chosen)} min
              </button>
            </>
          ) : (
            <div className="py-10 text-center">
              <p className="text-lg font-semibold text-white">Escolha um plano</p>
              <p className="mt-2 text-sm text-navy-100/70">
                Veja o que está incluído e siga para uma anamnese curta, só com perguntas da sua área.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Phone: the next step stays at the bottom of the screen */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-navy-950/95 p-4 backdrop-blur lg:hidden">
        <button
          type="button"
          disabled={!chosen}
          onClick={next}
          className="w-full rounded-2xl bg-neon-500 px-5 py-4 font-bold text-navy-950 transition hover:bg-neon-600 disabled:opacity-40"
        >
          {chosen ? `Continuar com ${chosen.title}` : 'Escolha um plano para continuar'}
        </button>
      </div>
    </div>
  );
}
