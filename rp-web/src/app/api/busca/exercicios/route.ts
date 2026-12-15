import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { searchExercises } from '@/lib/catalog';
import { exerciseThumbs } from '@/lib/exerciseDemo';
import { ACCESS_COOKIE } from '@/lib/session';

export async function GET(request: Request) {
  if (!(await cookies()).get(ACCESS_COOKIE)) {
    return NextResponse.json([], { status: 401 });
  }
  const term = new URL(request.url).searchParams.get('q') ?? '';
  const found = await searchExercises(term);
  const thumbs = await exerciseThumbs(found.map(exercise => exercise.id));
  return NextResponse.json(found.map(exercise => ({ ...exercise, thumb: thumbs.get(exercise.id) ?? null })));
}
