import 'server-only';

import { LIFT_FILTERS, isPowerlifting } from './powerlifting';
import { NOT_STRENGTH_GROUPS, normalizeName, rehabGroupsAskedBy, rehabGroupsOf, type RehabGroup } from './rehabGroups';
import { apiUrl } from './session';

/** Cache tag of the library's names, refreshed when a team adds an exercise */
export const CATALOG_TAG = 'exercise-catalog';

const PORTUGUESE = 7;
const ENGLISH = 2;

type Translation = { exercise: number; name: string; language: number };

let cache: { at: number; names: Map<number, string>; searchable: Map<number, string> } | null = null;

async function fetchLanguage(language: number): Promise<Translation[]> {
  const out: Translation[] = [];
  let url: string | null = `${apiUrl()}/api/v2/exercise-translation/?language=${language}&limit=500`;
  while (url) {
    const response: Response = await fetch(url, { next: { revalidate: 86400, tags: [CATALOG_TAG] } });
    if (!response.ok) {
      break;
    }
    const page = await response.json();
    out.push(...page.results.map((t: any) => ({ exercise: t.exercise, name: t.name, language })));
    url = page.next ? page.next.replace(/^https?:\/\/[^/]+/, apiUrl()) : null;
  }
  return out;
}

async function load() {
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) {
    return cache;
  }
  const [english, portuguese] = await Promise.all([fetchLanguage(ENGLISH), fetchLanguage(PORTUGUESE)]);
  const names = new Map<number, string>();
  for (const t of [...english, ...portuguese]) {
    names.set(t.exercise, t.name);
  }
  // Professionals also search by the English name, which many gyms use
  const searchable = new Map<number, string>();
  for (const t of [...english, ...portuguese]) {
    searchable.set(t.exercise, `${searchable.get(t.exercise) ?? ''} ${normalize(t.name)}`);
  }
  // The public library has copies under the same name (entries sent in Portuguese as English):
  // the lists and the search show one, preferring the exercise with a real English translation
  const englishNames = new Map(english.map(t => [t.exercise, normalize(t.name)]));
  const kept = new Map<string, number>();
  for (const [id, name] of names) {
    const key = normalize(name).trim();
    const other = kept.get(key);
    const translated = (exercise: number) => englishNames.has(exercise) && englishNames.get(exercise) !== key;
    if (other === undefined || (translated(id) && !translated(other)) || (translated(id) === translated(other) && id < other)) {
      kept.set(key, id);
    }
  }
  const shown = new Set(kept.values());
  for (const id of [...searchable.keys()]) {
    if (!shown.has(id)) {
      searchable.delete(id);
    }
  }
  cache = { at: Date.now(), names, searchable };
  return cache;
}

/** Loads the names again on the next search, after a team added an exercise */
export function forgetExerciseCatalog(): void {
  cache = null;
  categoryCache = null;
}

/** Exercise names of the public library, Portuguese where available */
export async function exerciseNames(): Promise<Map<number, string>> {
  return (await load()).names;
}

const normalize = normalizeName;

export async function searchExercises(term: string, limit = 20): Promise<{ id: number; name: string }[]> {
  const needle = normalize(term.trim());
  if (needle.length < 2) {
    return [];
  }
  const { names, searchable } = await load();
  const groups = rehabGroupsAskedBy(needle);
  const out: { id: number; name: string }[] = [];
  for (const [id, text] of searchable) {
    if (text.includes(needle) || (groups.length && rehabGroupsOf(text).some(group => groups.includes(group)))) {
      out.push({ id, name: names.get(id) ?? '' });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return out.slice(0, limit);
}

/** Exercises of some of the physiotherapy, stretching and mobility groups */
export async function rehabExercises(wanted: RehabGroup[]): Promise<{ id: number; name: string; groups: RehabGroup[] }[]> {
  const { names, searchable } = await load();
  const out: { id: number; name: string; groups: RehabGroup[] }[] = [];
  for (const [id, text] of searchable) {
    const groups = rehabGroupsOf(text);
    if (groups.some(group => wanted.includes(group))) {
      out.push({ id, name: names.get(id) ?? '', groups });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

let categoryCache: { at: number; byExercise: Map<number, number> } | null = null;

/** The category (body region) of each exercise of the library */
async function exerciseCategories(): Promise<Map<number, number>> {
  if (categoryCache && Date.now() - categoryCache.at < 60 * 60 * 1000) {
    return categoryCache.byExercise;
  }
  const byExercise = new Map<number, number>();
  let url: string | null = `${apiUrl()}/api/v2/exercise/?limit=500`;
  while (url) {
    const response: Response = await fetch(url, { next: { revalidate: 86400, tags: [CATALOG_TAG] } });
    if (!response.ok) {
      break;
    }
    const page = await response.json();
    for (const exercise of page.results) {
      byExercise.set(exercise.id, exercise.category);
    }
    url = page.next ? page.next.replace(/^https?:\/\/[^/]+/, apiUrl()) : null;
  }
  categoryCache = { at: Date.now(), byExercise };
  return byExercise;
}

/** Strength exercises (not stretching, mobility or foam rolling), of one body region or all */
export async function strengthExercises(category?: number, skipCategory?: number): Promise<{ id: number; name: string }[]> {
  const [{ names, searchable }, categories] = await Promise.all([load(), exerciseCategories()]);
  const out: { id: number; name: string }[] = [];
  for (const [id, text] of searchable) {
    if (rehabGroupsOf(text).some(group => NOT_STRENGTH_GROUPS.includes(group))) {
      continue;
    }
    if ((category && categories.get(id) !== category) || (skipCategory && categories.get(id) === skipCategory)) {
      continue;
    }
    out.push({ id, name: names.get(id) ?? '' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** The squat, bench press and deadlift and their variations; one of the three lifts or all */
export async function powerliftingExercises(lift?: string): Promise<{ id: number; name: string }[]> {
  const { names, searchable } = await load();
  const words = LIFT_FILTERS.find(filter => filter.key === lift)?.words;
  const out: { id: number; name: string }[] = [];
  for (const [id, text] of searchable) {
    if (isPowerlifting(text) && (!words || words.some(word => text.includes(word)))) {
      out.push({ id, name: names.get(id) ?? '' });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
