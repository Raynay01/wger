import { NextResponse } from 'next/server';
import { api } from '@/lib/api';
import { foodOption, isBarcode, type Ingredient } from '@/lib/foodSearch';

/** The food with this barcode; the server brings it from Open Food Facts when it doesn't know it yet */
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('codigo')?.trim() ?? '';
  if (!isBarcode(code)) {
    return NextResponse.json({ error: 'Código de barras inválido.' }, { status: 400 });
  }
  const page = await api<{ results: Ingredient[] }>('ingredient/', { query: { code, limit: 1 } });
  if (!page.results.length) {
    return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 });
  }
  return NextResponse.json(foodOption(page.results[0]));
}
