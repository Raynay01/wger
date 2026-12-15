/** Groups of the library for physiotherapy, stretching and mobility, matched by name (Portuguese or English) */
export const REHAB_GROUPS = [
  { key: 'alongamento', label: 'Alongamento', words: ['alongamento', 'stretch'] },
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
      'rotacao externa',
      'external rotation',
      'equilibrio',
      'balance',
      'propriocep',
      'superman',
      'super-homem',
      'pelvic tilt',
      'pelvica',
      'elastico',
      'band ',
    ],
  },
] as const;

export type RehabGroup = (typeof REHAB_GROUPS)[number]['key'];

/** The groups of the physiotherapy tab; stretching and mobility have tabs of their own */
export const PHYSIO_GROUPS: RehabGroup[] = ['liberacao', 'estabilidade'];

/** The groups that are not strength training */
export const NOT_STRENGTH_GROUPS: RehabGroup[] = ['alongamento', 'mobilidade', 'liberacao'];

/** Words that ask for all of these groups at once */
const ALL_WORDS = ['fisio', 'reabilit', 'rehab'];

export function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** The groups an exercise belongs to, from its searchable names (already normalized) */
export function rehabGroupsOf(searchable: string): RehabGroup[] {
  return REHAB_GROUPS.filter(group => group.words.some(word => searchable.includes(word))).map(group => group.key);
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
