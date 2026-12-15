import 'server-only';
import { apiUrl } from '@/lib/session';
import type { Service } from '@/lib/intake';

/** A card of the plan choice, as the team configures it (manage.py intake-team option) */
export type PlanOption = {
  key: string;
  services: Service[];
  title: string;
  tagline: string;
  description: string;
  benefits: string[];
  conditions: string;
  highlight: boolean;
  monthly_price: string;
  discount_percent: string;
  monthly_price_with_discount: string;
};

/** The active cards, public: read without the person's session; empty when the server is away */
export async function planOptions(): Promise<PlanOption[]> {
  const response = await fetch(`${apiUrl()}/api/v2/intake-options/`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  }).catch(() => null);
  if (!response?.ok) {
    return [];
  }
  const data = (await response.json()) as { options: PlanOption[] };
  return data.options;
}
