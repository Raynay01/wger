import { cookies } from 'next/headers';
import { ACCESS_COOKIE, apiUrl } from '@/lib/session';

const PASSED_ON = ['content-type', 'content-length', 'content-disposition', 'x-content-type-options'];

/** An exam or report of an intake, for its owner and the team (the API checks) */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return new Response(null, { status: 404 });
  }
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!access) {
    return new Response(null, { status: 401 });
  }
  const upstream = await fetch(`${apiUrl()}/api/v2/intake-document/${id}/file/`, {
    headers: { Authorization: `Bearer ${access}` },
    cache: 'no-store',
  });
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  for (const name of PASSED_ON) {
    const value = upstream.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  return new Response(upstream.ok ? upstream.body : null, { status: upstream.status, headers });
}
