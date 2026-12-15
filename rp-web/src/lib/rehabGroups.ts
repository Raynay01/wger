/** Groups of the library for physiotherapy, stretching and mobility, matched by name (Portuguese or English) */
export const REHAB_GROUPS = [
  { key: 'alongamento', label: 'Alongamento', words: ['alongamento', 'stretch', 'postura da crianca', 'ioga', 'yoga'] },
  { key: 'mobilidade', label: 'Mobilidade', words: ['mobilidade', 'mobility', 'circulos', 'circles'] },
  { key: 'liberacao', label: 'Liberação miofascial', words: ['liberacao miofascial', '-smr', 'foam roll'] },
  {
    key: 'estabilidade',
    label: 'Ativação e estabilidade',
    words: [
      'ativacao',
      'isometri',
      'prancha',
      'plank',
      'ponte',
      'bridge',
      'clamshell',
      'ostra',
      'bird dog',
      'perdigueiro',
      'dead bug',
      'canoa',
      'hollow',
      'pallof',
      'rotacao externa',
      'external rotation',
      'retracao escapular',
      'deslizamento na parede',
      'wall slide',
      'monster walk',
      'caminhada lateral',
      'pull apart',
      'equilibrio',
      'balance board',
      'propriocep',
      'superman',
      'super-homem',
      'pelvic tilt',
      'pelvica',
      'elastico',
    ],
  },
] as const;

export type RehabGroup = (typeof REHAB_GROUPS)[number]['key'];

/** The groups of the physiotherapy tab; stretching and mobility have tabs of their own */
export const PHYSIO_GROUPS: RehabGroup[] = ['liberacao', 'estabilidade'];

/** The groups that are not strength training: each exercise is in one tab only */
export const NOT_STRENGTH_GROUPS: RehabGroup[] = ['alongamento', 'mobilidade', 'liberacao', 'estabilidade'];

/** Words that ask for all of these groups at once */
const ALL_WORDS = ['fisio', 'reabilit', 'rehab'];

export function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Strength exercises that share a word with activation and stability (band, isometric hold, external rotation) */
const STRENGTH_WORDS = [
  'barbell',
  'barra',
  'snatch',
  'jerk',
  'supino',
  'bench press',
  'skull',
  'deadlift',
  'terra',
  'triceps',
  'rosca',
  'curl',
  'remada curvada',
  'flyes',
  'london',
  'trx',
  'pull-up',
  'good morning',
  'squat',
  'adductions',
];

/** The groups an exercise belongs to, from its searchable names (already normalized) */
export function rehabGroupsOf(searchable: string): RehabGroup[] {
  const groups: RehabGroup[] = REHAB_GROUPS.filter(group => group.words.some(word => searchable.includes(word))).map(group => group.key);
  // A stretch, mobility drill or foam rolling with a band is not an activation exercise
  if (groups.includes('estabilidade') && (groups.length > 1 || STRENGTH_WORDS.some(word => searchable.includes(word)))) {
    return groups.filter(group => group !== 'estabilidade');
  }
  return groups;
}

/** The groups a search term asks for: "fisioterapia" asks for the physiotherapy groups */
export function rehabGroupsAskedBy(needle: string): RehabGroup[] {
  if (needle.length >= 4 && ALL_WORDS.some(word => word.startsWith(needle) || needle.startsWith(word))) {
    return [...PHYSIO_GROUPS];
  }
  return [];
}

export function isRehabGroup(value: string | undefined): value is RehabGroup {
  return REHAB_GROUPS.some(group => group.key === value);
}
