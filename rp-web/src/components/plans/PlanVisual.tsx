/** The look of each modality: an accent and a drawn icon, from the card's services */

type Look = { accent: string; soft: string; ring: string; label: string; icon: 'leaf' | 'dumbbell' | 'both' | 'joint' };

const LOOKS: Record<string, Look> = {
  nutrition: { accent: 'text-amber-300', soft: 'from-amber-300/25', ring: 'ring-amber-300', label: 'Nutrição', icon: 'leaf' },
  training: { accent: 'text-neon-500', soft: 'from-neon-500/25', ring: 'ring-neon-500', label: 'Treino', icon: 'dumbbell' },
  both: { accent: 'text-neon-500', soft: 'from-neon-500/30', ring: 'ring-neon-500', label: 'Integrado', icon: 'both' },
  physio: { accent: 'text-sky-300', soft: 'from-sky-300/25', ring: 'ring-sky-300', label: 'Reabilitação', icon: 'joint' },
};

export function lookOf(services: string[]): Look {
  if (services.includes('physio')) {
    return LOOKS.physio;
  }
  if (services.includes('nutrition') && services.includes('training')) {
    return LOOKS.both;
  }
  return services.includes('training') ? LOOKS.training : LOOKS.nutrition;
}

function Leaf() {
  return (
    <>
      <path d="M8 34c0-14 10-24 26-26 0 16-10 26-24 26" />
      <path d="M8 34c6-8 12-13 20-17" />
    </>
  );
}

function Dumbbell() {
  return (
    <>
      <path d="M6 16v10M11 12v18M31 12v18M36 16v10" />
      <path d="M11 21h20" />
    </>
  );
}

function Joint() {
  return (
    <>
      <path d="M14 6v9a7 7 0 0 0 14 0V6" />
      <path d="M14 36v-7a7 7 0 0 1 14 0v7" />
      <path d="M4 21h6l3-4 4 8 3-4h18" />
    </>
  );
}

/** A modality's icon, drawn with the current text color */
export function PlanIcon({ services, className = 'size-10' }: { services: string[]; className?: string }) {
  const { icon } = lookOf(services);
  return (
    <svg
      viewBox="0 0 42 42"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {icon === 'leaf' && <Leaf />}
      {icon === 'dumbbell' && <Dumbbell />}
      {icon === 'joint' && <Joint />}
      {icon === 'both' && (
        <>
          <g transform="translate(-3 3) scale(0.62)">
            <Leaf />
          </g>
          <g transform="translate(17 13) scale(0.62)">
            <Dumbbell />
          </g>
        </>
      )}
    </svg>
  );
}

/** R$ 1.234,50, or R$ 199 for whole values */
export function reais(value: string): string {
  const number = Number(value);
  return number.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: Number.isInteger(number) ? 0 : 2,
  });
}
