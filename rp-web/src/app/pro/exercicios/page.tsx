import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, Button, Card, Empty, inputClass } from '@/components/ui';
import { exerciseNames, rehabExercises, searchExercises } from '@/lib/catalog';
import { freeMedia } from '@/lib/exerciseMedia';
import { isRehabGroup, normalizeName, REHAB_GROUPS, rehabGroupsAskedBy } from '@/lib/rehabGroups';
import { teamVideos } from '@/lib/teamVideos';

export const metadata: Metadata = { title: 'Exercícios' };

export default async function ExerciseLibraryPage({ searchParams }: { searchParams: Promise<{ q?: string; grupo?: string }> }) {
  const { q = '', grupo: chosenGroup } = await searchParams;
  // Searching "fisioterapia" or "reabilitação" lists the whole group
  const askedByTerm = rehabGroupsAskedBy(normalizeName(q.trim())).length > 0;
  const grupo = askedByTerm ? 'fisioterapia' : chosenGroup;
  const rehab = grupo === 'fisioterapia' || isRehabGroup(grupo);
  const [found, videos, names, free, rehabList] = await Promise.all([
    searchExercises(q, 60),
    teamVideos(),
    exerciseNames(),
    freeMedia(),
    rehab ? rehabExercises(isRehabGroup(grupo) ? grupo : undefined) : Promise.resolve([]),
  ]);
  const media = (id: number) =>
    videos.has(id) ? (
      <Badge tone="neon">Vídeo da equipe</Badge>
    ) : free.videos.has(id) ? (
      <Badge>Vídeo gratuito</Badge>
    ) : free.images.has(id) ? (
      <Badge tone="gray">Foto</Badge>
    ) : (
      <span className="text-sm text-gray-500">Gravar vídeo</span>
    );
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium ${active ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-100 bg-white text-navy-800 hover:bg-navy-100'}`;
  const recorded = [...videos.values()]
    .map(video => ({
      id: video.exercise,
      name: names.get(video.exercise) ?? `Exercício ${video.exercise}`,
      video,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Exercícios</h1>
        <p className="text-sm text-gray-600">
          A biblioteca de exercícios, com fotos e vídeos gratuitos e os vídeos da sua equipe. Um vídeo gravado aqui substitui o gratuito e aparece no
          treino e na fisioterapia de todos os pacientes que fazem o exercício.
        </p>
      </div>

      <form className="flex gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          aria-label="Buscar exercício"
          placeholder="Buscar: agachamento, alongamento, mobilidade…"
          className={`${inputClass} flex-1`}
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      <nav aria-label="Fisioterapia, alongamento e mobilidade" className="flex flex-wrap gap-2">
        <Link href="/pro/exercicios?grupo=fisioterapia" className={chip(grupo === 'fisioterapia')}>
          Fisioterapia, alongamento e mobilidade
        </Link>
        {REHAB_GROUPS.map(group => (
          <Link key={group.key} href={`/pro/exercicios?grupo=${group.key}`} className={chip(grupo === group.key)}>
            {group.label}
          </Link>
        ))}
        {rehab && (
          <Link href="/pro/exercicios" className="px-2 py-1.5 text-sm text-gray-600 underline">
            Limpar
          </Link>
        )}
      </nav>

      {rehab && (
        <Card
          title={`${grupo === 'fisioterapia' ? 'Fisioterapia, alongamento e mobilidade' : REHAB_GROUPS.find(g => g.key === grupo)?.label} (${rehabList.length})`}
        >
          {rehabList.length === 0 ? (
            <Empty title="Nenhum exercício neste grupo">Busque pelo nome ou grave o vídeo de um exercício da sua equipe.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-navy-100">
              {rehabList.map(exercise => (
                <li key={exercise.id}>
                  <Link href={`/pro/exercicios/${exercise.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-navy-700">
                    <span className="font-medium">{exercise.name}</span>
                    {media(exercise.id)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {!askedByTerm && q.trim().length >= 2 && (
        <Card title={`Resultados para “${q.trim()}”`}>
          {found.length === 0 ? (
            <Empty title="Nenhum exercício encontrado">Tente outro nome, em português ou em inglês.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-navy-100">
              {found.map(exercise => (
                <li key={exercise.id}>
                  <Link href={`/pro/exercicios/${exercise.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-navy-700">
                    <span className="font-medium">{exercise.name}</span>
                    {media(exercise.id)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title={`Com vídeo da equipe (${recorded.length})`}>
        {recorded.length === 0 ? (
          <Empty title="Nenhum vídeo ainda">Busque um exercício e toque em “Gravar vídeo”: o celular abre a câmera.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-navy-100">
            {recorded.map(item => (
              <li key={item.id}>
                <Link href={`/pro/exercicios/${item.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-navy-700">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-sm text-gray-500">{item.video.uploaded_by_name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
