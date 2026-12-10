'use server';

import { api, ApiError } from '@/lib/api';

export type ConnectState = { uri?: string; error?: string };

/** Asks the server for a login of the app's own and the address that opens the app with it */
export async function connectApp(_previous: ConnectState, formData: FormData): Promise<ConnectState> {
  try {
    const { return_uri } = await api<{ return_uri: string }>('care/app-handoff/', {
      method: 'POST',
      body: { state: String(formData.get('state') ?? '') },
    });
    return { uri: return_uri };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      return { error: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.' };
    }
    if (error instanceof ApiError) {
      return { error: 'Não foi possível conectar o app agora. Entre de novo no site e tente outra vez.' };
    }
    throw error;
  }
}
