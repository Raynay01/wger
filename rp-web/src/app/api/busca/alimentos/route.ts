import { NextResponse } from 'next/server';
import { api } from '@/lib/api';
import { foodOption, type Ingredient } from '@/lib/foodSearch';

/** Food search for the diet builder, values per 100 g */
export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (term.length < 2) {
    return NextResponse.json([]);
  }
  const page = await api<{ results: Ingredient[] }>('ingredient/', { query: { name__search: term, limit: 20 } });
  return NextResponse.json(page.results.map(foodOption));
}
