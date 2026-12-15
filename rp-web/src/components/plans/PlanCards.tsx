import Link from 'next/link';
import type { PlanOption } from '@/lib/plans';
import { lookOf, PlanIcon, reais } from './PlanVisual';

/** The plan cards of the home page: each opens the plan choice with that card picked */
export function PlanCards({ options }: { options: PlanOption[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {options.map((option, index) => {
        const look = lookOf(option.services);
        const discounted = Number(option.discount_percent) > 0;
        return (
          <li key={option.key} className="rise" style={{ animationDelay: `${index * 80}ms` }}>
            <Link
              href={`/comecar?plano=${option.key}`}
              className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-navy-900/80 p-6 transition duration-300 hover:-translate-y-1 hover:border-white/30 ${
                option.highlight ? `border-neon-500/60 ring-1 ${look.ring}` : 'border-white/10'
              }`}
            >
              <span
                aria-hidden
                className={`pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-gradient-to-br ${look.soft} to-transparent blur-2xl transition duration-500 group-hover:scale-125`}
              />
              {option.highlight && (
                <span className="absolute right-5 top-5 rounded-full bg-neon-500 px-3 py-1 text-xs font-bold text-navy-950">
                  Mais completo
                </span>
              )}
              <span className={`grid size-14 place-items-center rounded-2xl bg-white/5 ${look.accent}`}>
                <PlanIcon services={option.services} />
              </span>
              <span className={`mt-5 text-xs font-semibold uppercase tracking-[0.2em] ${look.accent}`}>{look.label}</span>
              <span className="mt-1 text-xl font-bold text-white">{option.title}</span>
              <span className="mt-2 text-sm leading-relaxed text-navy-100/80">{option.tagline}</span>
              <span className="mt-auto pt-6">
                {discounted && (
                  <span className="block text-xs text-navy-100/60 line-through">{reais(option.monthly_price)}</span>
                )}
                <span className="text-2xl font-bold text-white">{reais(option.monthly_price_with_discount)}</span>
                <span className="text-sm text-navy-100/70"> /mês</span>
              </span>
              <span className={`mt-4 inline-flex items-center gap-1 text-sm font-semibold ${look.accent}`}>
                Conhecer o plano
                <span aria-hidden className="transition group-hover:translate-x-1">
                  →
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
