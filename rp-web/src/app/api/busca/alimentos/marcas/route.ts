import { NextResponse } from 'next/server';
import { api, ApiError } from '@/lib/api';

export type BrandProduct = {
  code: string;
  name: string;
  brand: string;
  quantity: string;
  energy: number;
  protein: number | null;
  carbohydrates: number | null;
  fat: number | null;
};

/** Branded products and ready meals sold in Brazil, from Open Food Facts */
export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (term.length < 3) {
    return NextResponse.json([]);
  }
  try {
    return NextResponse.json(await api<BrandProduct[]>('ingredient-off-search/', { query: { q: term } }));
  } catch (error) {
    if (error instanceof ApiError && (error.status === 503 || error.status === 429)) {
      const message = error.status === 429 ? 'Muitas buscas seguidas. Espere um minuto.' : 'O Open Food Facts não respondeu. Tente de novo.';
      return NextResponse.json({ error: message }, { status: error.status });
    }
    throw error;
  }
}
