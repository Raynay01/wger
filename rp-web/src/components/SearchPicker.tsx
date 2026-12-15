'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { BarcodeScanner } from './BarcodeScanner';
import { ExerciseThumb } from './ExerciseThumb';
import { inputClass } from './ui';

type Option = { id: number; name: string; detail?: string; thumb?: { kind: 'video' | 'image'; src: string } | null };
type BrandProduct = {
  code: string;
  name: string;
  brand: string;
  quantity: string;
  energy: number;
  protein: number | null;
  carbohydrates: number | null;
  fat: number | null;
};

function describeBrand(p: BrandProduct): string {
  const grams = (value: number | null) => (value === null ? '?' : value);
  const head = [p.brand, p.quantity].filter(Boolean).join(' · ');
  return `${head ? `${head} · ` : ''}${Math.round(p.energy)} kcal · P ${grams(p.protein)} g · C ${grams(p.carbohydrates)} g · G ${grams(p.fat)} g (100 g) · Open Food Facts`;
}

function describe(kind: 'food' | 'exercise', item: any): string | undefined {
  if (kind === 'food') {
    const brand = item.brand ? `${item.brand} · ` : '';
    const source = item.source ? ` · ${item.source}` : '';
    return `${brand}${Math.round(item.energy)} kcal · P ${item.protein} g · C ${item.carbohydrates} g · G ${item.fat} g (100 g)${source}`;
  }
  return undefined;
}

/**
 * Search box that fills a hidden input with the chosen id, for foods or exercises
 */
export function SearchPicker({
  kind,
  name,
  label,
  placeholder,
  required = true,
  nameField,
  onChange,
}: {
  kind: 'food' | 'exercise';
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  nameField?: string;
  /** For client components that react to the choice */
  onChange?: (id: number | null) => void;
}) {
  const endpoint = kind === 'food' ? '/api/busca/alimentos' : '/api/busca/exercicios';
  const [term, setTerm] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [chosen, setChosen] = useState<Option | null>(null);
  const listId = useId();
  const [brands, setBrands] = useState<BrandProduct[] | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const food = kind === 'food';

  const choose = useCallback(
    (option: Option) => {
      setChosen(option);
      setOptions([]);
      setBrands(null);
      setNotice('');
      onChange?.(option.id);
    },
    [onChange],
  );

  /** Brings the product with this barcode into the catalog (from Open Food Facts if needed) */
  const chooseByCode = useCallback(
    async (code: string) => {
      setBusy(true);
      setNotice('');
      const response = await fetch(`/api/busca/alimentos/codigo?codigo=${code}`).catch(() => null);
      setBusy(false);
      if (response?.ok) {
        const item = await response.json();
        choose({ id: item.id, name: item.name, detail: describe('food', item) });
        return true;
      }
      setNotice(
        response?.status === 404
          ? `Não achei o produto ${code}. Cadastre em Alimentos com os valores do rótulo.`
          : 'Não consegui buscar o produto agora. Tente de novo.',
      );
      return false;
    },
    [choose],
  );

  const scanned = useCallback(
    (code: string) => {
      setScanning(false);
      chooseByCode(code);
    },
    [chooseByCode],
  );

  async function searchBrands() {
    setBusy(true);
    setNotice('');
    const response = await fetch(`/api/busca/alimentos/marcas?q=${encodeURIComponent(term.trim())}`).catch(() => null);
    setBusy(false);
    const data = await response?.json().catch(() => null);
    if (!response?.ok) {
      setNotice(data?.error ?? 'Não consegui buscar agora. Tente de novo.');
      return;
    }
    setBrands(data);
    if (!data.length) {
      setNotice('Nenhum produto de marca encontrado com esse nome.');
    }
  }

  useEffect(() => {
    setBrands(null);
    setNotice('');
    if (chosen || term.trim().length < 2) {
      setOptions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const response = await fetch(`${endpoint}?q=${encodeURIComponent(term)}`, { signal: controller.signal }).catch(() => null);
      if (response?.ok) {
        const items = await response.json();
        setOptions(items.map((item: any) => ({ id: item.id, name: item.name, detail: describe(kind, item), thumb: item.thumb })));
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, chosen, endpoint, kind]);

  return (
    <div className="relative flex flex-col gap-1 text-sm">
      <label htmlFor={listId} className="font-medium text-navy-800">
        {label}
      </label>
      <input type="hidden" name={name} value={chosen?.id ?? ''} />
      {nameField && <input type="hidden" name={nameField} value={chosen?.name ?? ''} />}
      <input
        id={listId}
        value={chosen ? chosen.name : term}
        onChange={e => {
          setChosen(null);
          setTerm(e.target.value);
          onChange?.(null);
        }}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={`${listId}-list`}
        className={inputClass}
      />
      {food && !chosen && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <button type="button" onClick={() => setScanning(true)} className="font-medium text-navy-700 underline">
            📷 Ler código de barras
          </button>
          {term.trim().length >= 3 && (
            <button type="button" onClick={searchBrands} disabled={busy} className="font-medium text-navy-700 underline disabled:opacity-50">
              Buscar produtos de marca e pratos prontos
            </button>
          )}
        </div>
      )}
      {busy && <p className="text-xs text-gray-500">Buscando…</p>}
      {notice && (
        <p role="status" className="text-xs text-amber-800">
          {notice}
        </p>
      )}
      {(options.length > 0 || (brands && brands.length > 0)) && (
        <ul
          id={`${listId}-list`}
          role="listbox"
          className="absolute top-full z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-navy-100 bg-white shadow-lg"
        >
          {options.map(option => (
            <li key={option.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => choose(option)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-navy-100">
                {kind === 'exercise' && <ExerciseThumb thumb={option.thumb} />}
                <span className="flex flex-col items-start">
                  <span className="font-medium">{option.name}</span>
                  {option.detail && <span className="text-xs text-gray-500">{option.detail}</span>}
                </span>
              </button>
            </li>
          ))}
          {brands && brands.length > 0 && (
            <li role="presentation" className="border-t border-navy-100 bg-navy-100/50 px-3 py-1 text-xs font-semibold text-navy-800">
              Produtos de marca (Open Food Facts)
            </li>
          )}
          {brands?.map(product => (
            <li key={product.code} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => chooseByCode(product.code)}
                className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-navy-100"
              >
                <span className="font-medium">{product.name}</span>
                <span className="text-xs text-gray-500">{describeBrand(product)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {scanning && <BarcodeScanner onCode={scanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
