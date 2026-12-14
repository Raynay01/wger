'use server';

import { api, ApiError } from '@/lib/api';
import type { Answers, Intake } from '@/lib/intake';

const UUID = /^[0-9a-f-]{36}$/;

/** The ids end up in the API path: only UUIDs pass */
function checkIds(...ids: string[]) {
  if (!ids.every(id => UUID.test(id))) {
    throw new Error('Identificador inválido.');
  }
}

export type SaveResult = { intake?: Intake & { errors: Record<string, string> }; error?: string };

/** Saves the changed answers; the valid ones are kept even when others fail */
export async function saveAnswers(id: string, answers: Answers | Record<string, null>): Promise<SaveResult> {
  checkIds(id);
  try {
    return { intake: await api(`intake/${id}/`, { method: 'PATCH', body: { answers } }) };
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: error.message };
    }
    throw error;
  }
}

export type SubmitResult = { ok?: boolean; missing?: string[]; error?: string };

export async function submitIntake(id: string): Promise<SubmitResult> {
  checkIds(id);
  try {
    await api(`intake/${id}/submit/`, { method: 'POST' });
    return { ok: true };
  } catch (error) {
    if (error instanceof ApiError) {
      const missing = (error.data as { missing?: string[] } | null)?.missing;
      return missing ? { missing } : { error: error.message };
    }
    throw error;
  }
}

export async function removeDocument(id: string, document: string): Promise<{ error?: string }> {
  checkIds(id, document);
  try {
    await api(`intake/${id}/documents/${document}/`, { method: 'DELETE' });
    return {};
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: error.message };
    }
    throw error;
  }
}
