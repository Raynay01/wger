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
