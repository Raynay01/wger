import { api } from '@/lib/api';

export type SubscriptionState = 'not_required' | 'exempt' | 'trial' | 'active' | 'expired';

export type Subscription = {
  state: SubscriptionState;
  trial_ends: string | null;
  paid_until: string | null;
  price: string;
  payments: boolean;
};

export function subscriptionStatus(): Promise<Subscription> {
  return api<Subscription>('care/subscription/');
}

/** Whole days left until a date, at least 0 */
export function daysLeft(until: string | null): number {
  if (!until) {
    return 0;
  }
  return Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 86_400_000));
}
