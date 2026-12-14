import 'server-only';
import { notFound } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { Service, WarningSign } from '@/lib/intake';

export type Person = { name: string; email: string; whatsapp: string };

export type TriageItem = {
  id: string;
  person: Person;
  services: Service[];
  submitted_at: string;
  warning_signs: number;
  documents: number;
};

export type TriageDetail = {
  id: string;
  person: Person;
  services: Service[];
  submitted_at: string;
  warning_signs: WarningSign[];
  summary: { question: string; answer: string }[];
  report: { id: string; title: string; items: { id: string; question: string; answer: string }[] }[];
  documents: { id: string; name: string; kind: 'image' | 'pdf'; created: string }[];
};

/** A team call: null when the account is not one of the configured recipients */
export async function teamApi<T>(path: string): Promise<T | null> {
  try {
    return await api<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      return null;
    }
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}
