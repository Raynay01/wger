'use client';

import { useActionState, useEffect } from 'react';
import { Button, Notice } from '@/components/ui';
import { APP_NAME } from '@/lib/brand';
import { connectApp, type ConnectState } from './actions';

/** Confirms the connection, then opens the app with its new login */
export function ConnectApp({ state }: { state: string }) {
  const [result, action, pending] = useActionState<ConnectState, FormData>(connectApp, {});

  useEffect(() => {
    if (result.uri) {
      window.location.href = result.uri;
    }
  }, [result.uri]);

  if (result.uri) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">Pronto! O app {APP_NAME} deve abrir sozinho.</Notice>
        {/* The browser may wait for a tap before it opens an app */}
        <a
          href={result.uri}
          className="inline-flex items-center justify-center rounded-xl bg-navy-900 px-4 py-3 text-sm font-semibold text-white hover:bg-navy-700"
        >
          Abrir o app {APP_NAME}
        </a>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      {result.error && <Notice tone="error">{result.error}</Notice>}
      <input type="hidden" name="state" value={state} />
      <Button type="submit" disabled={pending} className="py-3">
        {pending ? 'Conectando…' : `Conectar o app ${APP_NAME}`}
      </Button>
    </form>
  );
}
