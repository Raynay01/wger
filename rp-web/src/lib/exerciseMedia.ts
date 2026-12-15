import 'server-only';

import { apiUrl } from './session';

/** A free demonstration of the public library (wger.de, Creative Commons) */
export type FreeMedia = { src: string; credit: string; frames: string[] };

type Media = { videos: Map<number, FreeMedia>; images: Map<number, FreeMedia> };

let cache: { at: number; media: Media } | null = null;

async function fetchAll(path: string): Promise<any[]> {
  const out: any[] = [];
  let url: string | null = `${apiUrl()}/api/v2/${path}`;
  while (url) {
    const response: Response = await fetch(url, { next: { revalidate: 3600 } });
    if (!response.ok) {
      break;
    }
    const page = await response.json();
    out.push(...page.results);
    url = page.next ? page.next.replace(/^https?:\/\/[^/]+/, apiUrl()) : null;
  }
  return out;
}

/** The file's path on this site: /media/ is served next to the web app */
function mediaPath(url: string): string {
  try {
    return new URL(url, 'http://local').pathname;
  } catch {
    return '';
  }
}

function credit(item: any, licenses: Map<number, string>): string {
  const license = licenses.get(item.license) ?? 'licença livre';
  return item.license_author ? `${item.license_author} · ${license}` : license;
}

function byExercise(items: any[], licenses: Map<number, string>, key: 'video' | 'image'): Map<number, FreeMedia> {
  const out = new Map<number, FreeMedia>();
  // The main file first, then any other
  for (const item of [...items].sort((a, b) => Number(b.is_main) - Number(a.is_main))) {
    const src = mediaPath(item[key] ?? '');
    const known = out.get(item.exercise);
    if (src && !known) {
      out.set(item.exercise, { src, credit: credit(item, licenses), frames: [src] });
    } else if (src && known && known.frames.length < 4) {
      // Photos of the start and end of the movement, shown one after the other
      known.frames.push(src);
    }
  }
  return out;
}

/** Videos and images of the public library by exercise, cached for an hour */
export async function freeMedia(): Promise<Media> {
  if (cache && Date.now() - cache.at < 60 * 60 * 1000) {
    return cache.media;
  }
  const [videos, images, licenses] = await Promise.all([
    fetchAll('video/?limit=100'),
    fetchAll('exerciseimage/?limit=100'),
    fetchAll('license/?limit=100'),
  ]);
  const names = new Map<number, string>(licenses.map(l => [l.id, l.short_name]));
  const media = { videos: byExercise(videos, names, 'video'), images: byExercise(images, names, 'image') };
  cache = { at: Date.now(), media };
  return media;
}

/** How to do the exercise, as plain text: the Portuguese description, else the English one */
export async function exerciseSteps(exercise: number): Promise<string> {
  const response = await fetch(`${apiUrl()}/api/v2/exerciseinfo/${exercise}/`, { next: { revalidate: 3600 } });
  if (!response.ok) {
    return '';
  }
  const info = await response.json();
  const translations: { language: number; description: string }[] = info.translations ?? [];
  const chosen = [7, 2].map(language => translations.find(t => t.language === language && t.description)).find(Boolean);
  return (chosen?.description ?? '')
    .replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
