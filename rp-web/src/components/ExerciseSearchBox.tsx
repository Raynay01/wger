'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { Button, inputClass } from '@/components/ui';

type Suggestion = { id: number; name: string; thumb: { kind: 'video' | 'image'; src: string; frames?: string[] } | null };

/**
 * Search of the exercise library: while typing, the matching exercises show up
 * under the field with their moving picture; Enter lists all the results
 */
export function ExerciseSearchBox({ initial }: { initial: string }) {
  const [term, setTerm] = useState(initial);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const needle = term.trim();
    if (needle.length < 2) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/busca/exercicios?q=${encodeURIComponent(needle)}`, { signal: controller.signal });
        setItems(response.ok ? ((await response.json()) as Suggestion[]).slice(0, 8) : []);
      } catch {
        // A newer term replaced this one
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const showList = open && term.trim().length >= 2;

  return (
    <div ref={box} className="relative">
      <form className="flex gap-2" role="search">
        <input
          name="q"
          value={term}
          onChange={event => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
          autoComplete="off"
          aria-label="Buscar exercício"
          aria-expanded={showList}
          aria-controls="sugestoes-exercicios"
          placeholder="Digite: supino, agachamento, alongamento…"
          className={`${inputClass} flex-1`}
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>
      {showList && (
        <div
          id="sugestoes-exercicios"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-[70vh] overflow-y-auto rounded-xl border border-navy-100 bg-white p-1 shadow-lg"
        >
          {items.length === 0 ? (
            <p className="px-3 py-3 text-sm text-gray-500">{loading ? 'Buscando…' : 'Nenhum exercício com esse nome.'}</p>
          ) : (
            <ul aria-label="Sugestões de exercícios">
              {items.map(item => (
                <li key={item.id}>
                  <Link href={`/pro/exercicios/${item.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-navy-100/60">
                    <ExerciseThumb thumb={item.thumb} size="h-16 w-16" />
                    <span className="font-medium">{item.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
