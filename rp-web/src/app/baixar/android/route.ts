import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { apkInfo, apkPath } from '@/lib/apk';

/** The Android app (APK) published on this server, as a download */
export async function GET() {
  const info = await apkInfo();
  if (!info) {
    return new Response('O app para Android ainda não foi publicado neste servidor.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return new Response(Readable.toWeb(createReadStream(apkPath())) as ReadableStream, {
    headers: {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': String(info.size),
      'Content-Disposition': 'attachment; filename="ALMOVA.apk"',
      // A new version replaces the file: never a stale copy from a cache
      'Cache-Control': 'no-store',
    },
  });
}
