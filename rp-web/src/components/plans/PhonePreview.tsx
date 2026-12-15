/** A drawn phone with the "Meu Dia" screen, for the home page (decorative) */
export function PhonePreview() {
  return (
    <div aria-hidden className="float relative mx-auto w-[280px] sm:w-[300px]">
      <div className="absolute -inset-10 rounded-full bg-neon-500/20 blur-3xl" />
      <div className="relative rounded-[2.75rem] border border-white/15 bg-navy-950 p-3 shadow-2xl">
        <div className="overflow-hidden rounded-[2.2rem] bg-[#f6f8fb] text-navy-900">
          <div className="bg-navy-900 px-5 pb-5 pt-7 text-white">
            <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-white/20" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neon-500">Meu dia</p>
            <p className="text-lg font-bold">Terça-feira</p>
          </div>
          <div className="flex flex-col gap-3 p-4">
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold">Treino A · Pernas</p>
                <span className="rounded-full bg-neon-100 px-2 py-0.5 text-[10px] font-bold text-neon-700">4/6</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-navy-100">
                <div className="h-1.5 w-2/3 rounded-full bg-neon-600" />
              </div>
              <p className="mt-2 text-[10px] text-gray-500">Agachamento · 4 × 8 · 60 kg · RPE 8</p>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="text-xs font-bold">Alimentação</p>
              <div className="mt-2 flex items-end gap-3">
                <p className="text-xl font-bold">
                  1.640 <span className="text-[10px] font-normal text-gray-500">/ 2.100 kcal</span>
                </p>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  ['bg-protein', 'w-3/4', 'Proteína'],
                  ['bg-carbs', 'w-1/2', 'Carbo'],
                  ['bg-fat', 'w-2/3', 'Gordura'],
                ].map(([color, width, name]) => (
                  <div key={name}>
                    <div className="h-1.5 rounded-full bg-navy-100">
                      <div className={`h-1.5 rounded-full ${color} ${width}`} />
                    </div>
                    <p className="mt-1 text-[9px] text-gray-500">{name}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="text-xs font-bold">Fisioterapia · dor hoje</p>
              <div className="mt-2 flex gap-1">
                {Array.from({ length: 11 }, (_, n) => (
                  <span
                    key={n}
                    className={`grid h-5 flex-1 place-items-center rounded text-[8px] font-bold ${
                      n === 3 ? 'bg-sky-500 text-white' : 'bg-navy-100 text-gray-500'
                    }`}
                  >
                    {n}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
