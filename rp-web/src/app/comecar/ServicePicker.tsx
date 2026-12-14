'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SERVICES, type Service } from '@/lib/intake';

/** The services to start with: one, two or all three */
export function ServicePicker() {
  const router = useRouter();
  const [chosen, setChosen] = useState<Service[]>([]);
  const minutes = SERVICES.filter(s => chosen.includes(s.id)).reduce((sum, s) => sum + s.minutes, 0);
  // Shared questions are asked once, so a combination takes less than the sum
  const estimate = chosen.length > 1 ? Math.round(minutes * 0.8) : minutes;

  function toggle(id: Service) {
    setChosen(current => (current.includes(id) ? current.filter(s => s !== id) : [...current, id]));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Serviços">
        {SERVICES.map(service => {
          const selected = chosen.includes(service.id);
          return (
            <button
              key={service.id}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(service.id)}
              className={`flex flex-col gap-2 rounded-2xl border-2 p-5 text-left transition ${
                selected
                  ? 'border-neon-500 bg-neon-100'
                  : 'border-navy-700 bg-navy-800 text-white hover:border-neon-500'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={`text-lg font-bold ${selected ? 'text-navy-900' : 'text-white'}`}>
                  {service.title}
                </span>
                <span
                  aria-hidden
                  className={`grid size-6 place-items-center rounded-full border-2 text-sm font-bold ${
                    selected ? 'border-navy-900 bg-navy-900 text-neon-500' : 'border-navy-100/60'
                  }`}
                >
                  {selected ? '✓' : ''}
                </span>
              </span>
              <span className={`text-sm ${selected ? 'text-navy-800' : 'text-navy-100'}`}>{service.text}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={!chosen.length}
        onClick={() => router.push(`/comecar/anamnese?servicos=${chosen.join(',')}`)}
        className="rounded-xl bg-neon-500 px-5 py-3 font-semibold text-navy-900 transition hover:bg-neon-600 disabled:opacity-40"
      >
        {chosen.length ? `Começar a anamnese (cerca de ${estimate} min)` : 'Escolha pelo menos um serviço'}
      </button>
      <p className="text-xs text-navy-100/80">
        Escolheu mais de um? As perguntas em comum aparecem uma vez só. Dá para parar e continuar depois: tudo fica
        salvo.
      </p>
    </div>
  );
}
