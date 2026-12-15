import 'server-only';

import { freeMedia } from './exerciseMedia';
import { teamVideos } from './teamVideos';

/** What a patient sees for an exercise: the team's video, else a free video, else an image */
export type Demo = { kind: 'video' | 'image'; src: string; team: boolean; note?: string; credit?: string };

export async function exerciseDemos(exercises: (number | null | undefined)[]): Promise<Map<number, Demo>> {
  const ids = [...new Set(exercises.filter((id): id is number => typeof id === 'number'))];
  const out = new Map<number, Demo>();
  if (ids.length === 0) {
    return out;
  }
  const [team, free] = await Promise.all([teamVideos(ids), freeMedia()]);
  for (const id of ids) {
    const own = team.get(id);
    const video = free.videos.get(id);
    const image = free.images.get(id);
    if (own) {
      out.set(id, { kind: 'video', src: `/api/videos-exercicio/${own.id}`, team: true, note: own.note });
    } else if (video) {
      out.set(id, { kind: 'video', src: video.src, team: false, credit: video.credit });
    } else if (image) {
      out.set(id, { kind: 'image', src: image.src, team: false, credit: image.credit });
    }
  }
  return out;
}

/** A small moving picture of each exercise for search results: the team's video, else a free video, else its photos */
export type Thumb = { kind: 'video' | 'image'; src: string; frames?: string[] };

export async function exerciseThumbs(exercises: number[]): Promise<Map<number, Thumb>> {
  const out = new Map<number, Thumb>();
  if (exercises.length === 0) {
    return out;
  }
  const [team, free] = await Promise.all([teamVideos(exercises), freeMedia()]);
  for (const id of exercises) {
    const own = team.get(id);
    const image = free.images.get(id);
    const video = free.videos.get(id);
    if (own) {
      out.set(id, { kind: 'video', src: `/api/videos-exercicio/${own.id}` });
    } else if (video) {
      out.set(id, { kind: 'video', src: video.src });
    } else if (image) {
      out.set(id, { kind: 'image', src: image.src, frames: image.frames });
    }
  }
  return out;
}
