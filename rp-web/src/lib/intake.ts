/** The intake questionnaire as the server defines it (wger/intake/questionnaire.py) */

export type Service = 'nutrition' | 'training' | 'physio';

export const SERVICES: { id: Service; title: string; text: string; minutes: number }[] = [
  {
    id: 'nutrition',
    title: 'Nutrição',
    text: 'Plano alimentar feito para a sua rotina, com acompanhamento da nutricionista.',
    minutes: 4,
  },
  {
    id: 'training',
    title: 'Treinamento físico',
    text: 'Treino personalizado no app, com progressão e acompanhamento do profissional.',
    minutes: 3,
  },
  {
    id: 'physio',
    title: 'Fisioterapia e reabilitação',
    text: 'Para dor, lesão, recuperação de cirurgia ou voltar ao esporte com segurança.',
    minutes: 6,
  },
];

export type Option = { value: string; label: string };

export type Question = {
  id: string;
  label: string;
  kind: 'single' | 'multi' | 'text' | 'longtext' | 'number' | 'scale' | 'yesno' | 'date' | 'body' | 'grid' | 'consent';
  options: Option[];
  rows: Option[];
  required: boolean;
  show_if: { question: string; values: string[] } | null;
  hint: string;
  unit: string;
  min: number | null;
  max: number | null;
};

export type Section = {
  id: string;
  title: string;
  intro: string;
  documents: boolean;
  questions: Question[];
};

export type Form = {
  services: Service[];
  labels: Record<Service, string>;
  sections: Section[];
  body_regions: Record<string, string>;
};

export type Answer = string | number | boolean | string[] | Record<string, string>;
export type Answers = Record<string, Answer>;

export type WarningSign = { question: string; option: string; level: 'urgent' | 'medical'; text: string };

export type IntakeDocument = { id: string; name: string; kind: 'image' | 'pdf'; created: string };

export type Intake = {
  id: string;
  services: Service[];
  answers: Answers;
  status: 'draft' | 'submitted';
  missing: string[];
  warning_signs: WarningSign[];
  documents: IntakeDocument[];
  created: string;
  submitted_at: string | null;
};

export type Offer = {
  plans: { service: Service; name: string; monthly_price: string; scope: string }[];
  total: string;
  discount_percent: string;
  total_with_discount: string;
  contacts: { name: string; whatsapp: string }[];
  /** Online payment through Mercado Pago is configured on the server */
  payments?: boolean;
};

export function parseServices(value: string | undefined): Service[] {
  const chosen = new Set((value ?? '').split(','));
  return SERVICES.map(s => s.id).filter(id => chosen.has(id));
}

export function isEmpty(value: Answer | undefined): boolean {
  return (
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0)
  );
}

/** Whether a follow-up question shows with these answers (same rule as the server) */
export function isVisible(question: Question, answers: Answers): boolean {
  if (!question.show_if) {
    return true;
  }
  const value = answers[question.show_if.question];
  if (Array.isArray(value)) {
    return value.some(v => question.show_if!.values.includes(v));
  }
  return typeof value === 'string' && question.show_if.values.includes(value);
}

export function money(value: string): string {
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export type Payment = {
  id: string;
  services: Service[];
  title: string;
  amount: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'refunded';
  method: string;
  created: string;
  paid_at: string | null;
};
