import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ACCESS_COOKIE, apiUrl, secondsLeft } from '@/lib/session';

const MAX_BYTES = 21 * 1024 * 1024;

/** Attaches an exam or report to the intake; the API validates and scans it */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return NextResponse.json({ message: 'Anamnese não encontrada.' }, { status: 404 });
  }
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (secondsLeft(access) <= 0) {
    return NextResponse.json({ message: 'Sua sessão expirou. Recarregue a página.' }, { status: 401 });
  }
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BYTES) {
    return NextResponse.json({ message: 'O arquivo passa do limite de 20 MB.' }, { status: 413 });
  }
  const upstream = await fetch(`${apiUrl()}/api/v2/intake/${id}/documents/`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${access}`,
      'Accept': 'application/json',
      'Accept-Language': 'pt-BR',
      'Content-Type': request.headers.get('content-type') ?? '',
      ...(length ? { 'Content-Length': String(length) } : {}),
    },
    body: request.body,
    // @ts-expect-error: required by Node's fetch for a streamed body
    duplex: 'half',
  });
  const data = await upstream.json().catch(() => null);
  return NextResponse.json(data, { status: upstream.status });
}
