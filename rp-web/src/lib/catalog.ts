import 'server-only';

import { normalizeName, rehabGroupsAskedBy, rehabGroupsOf, type RehabGroup } from './rehabGroups';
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
  cache = { at: Date.now(), names, searchable };
  return cache;
}

/** Loads the names again on the next search, after a team added an exercise */
export function forgetExerciseCatalog(): void {
  cache = null;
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
    if (text.includes(needle) || (groups.length && rehabGroupsOf(text).length)) {
      out.push({ id, name: names.get(id) ?? '' });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return out.slice(0, limit);
}

/** Exercises of the physiotherapy, stretching and mobility groups; one group or all of them */
export async function rehabExercises(group?: RehabGroup): Promise<{ id: number; name: string; groups: RehabGroup[] }[]> {
  const { names, searchable } = await load();
  const out: { id: number; name: string; groups: RehabGroup[] }[] = [];
  for (const [id, text] of searchable) {
    const groups = rehabGroupsOf(text);
    if (groups.length && (!group || groups.includes(group))) {
      out.push({ id, name: names.get(id) ?? '', groups });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
