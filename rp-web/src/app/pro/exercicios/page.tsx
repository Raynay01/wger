import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorFromQuery } from '@/components/ErrorFromQuery';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { Badge, Button, Card, Empty, Field, inputClass } from '@/components/ui';
import { api } from '@/lib/api';
import { exerciseNames, rehabExercises, searchExercises } from '@/lib/catalog';
import { freeMedia } from '@/lib/exerciseMedia';
import { isRehabGroup, normalizeName, REHAB_GROUPS, rehabGroupsAskedBy } from '@/lib/rehabGroups';
import { professionalContext } from '@/lib/roles';
import { teamVideos } from '@/lib/teamVideos';
import { createTeamExercise } from '../actions';

const CATEGORY_NAMES: Record<string, string> = {
  Abs: 'Abdômen',
  Arms: 'Braços',
  Back: 'Costas',
  Calves: 'Panturrilhas',
  Cardio: 'Cardio',
  Chest: 'Peito',
  Legs: 'Pernas',
  Shoulders: 'Ombros',
};

export const metadata: Metadata = { title: 'Exercícios' };

export default async function ExerciseLibraryPage({ searchParams }: { searchParams: Promise<{ q?: string; grupo?: string; erro?: string }> }) {
  const { q = '', grupo: chosenGroup, erro } = await searchParams;
  // Searching "fisioterapia" or "reabilitação" lists the whole group
  const askedByTerm = rehabGroupsAskedBy(normalizeName(q.trim())).length > 0;
  const grupo = askedByTerm ? 'fisioterapia' : chosenGroup;
  const rehab = grupo === 'fisioterapia' || isRehabGroup(grupo);
  const [found, videos, names, free, rehabList, { organizations }, categories] = await Promise.all([
    searchExercises(q, 60),
    teamVideos(),
    exerciseNames(),
    freeMedia(),
    rehab ? rehabExercises(isRehabGroup(grupo) ? grupo : undefined) : Promise.resolve([]),
    professionalContext(),
    api<{ results: { id: number; name: string }[] }>('exercisecategory/', { query: { limit: 50 } }).then(page => page.results),
  ]);
  const thumbOf = (id: number) => {
    const own = videos.get(id);
    if (own) {
      return { kind: 'video' as const, src: `/api/videos-exercicio/${own.id}` };
    }
    const video = free.videos.get(id) ?? null;
    if (video) {
      return { kind: 'video' as const, src: video.src };
    }
    const image = free.images.get(id) ?? null;
    return image ? { kind: 'image' as const, src: image.src, frames: image.frames } : null;
  };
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

      <ErrorFromQuery erro={erro} />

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
                  <Link href={`/pro/exercicios/${exercise.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-navy-700">
                    <span className="flex items-center gap-3">
                      <ExerciseThumb thumb={thumbOf(exercise.id)} />
                      <span className="font-medium">{exercise.name}</span>
                    </span>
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
                  <Link href={`/pro/exercicios/${exercise.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-navy-700">
                    <span className="flex items-center gap-3">
                      <ExerciseThumb thumb={thumbOf(exercise.id)} />
                      <span className="font-medium">{exercise.name}</span>
                    </span>
                    {media(exercise.id)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="Não achou o exercício? Cadastre">
        <form action={createTeamExercise} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="back" value="/pro/exercicios" />
          <Field label="Nome do exercício">
            <input
              name="name"
              required
              minLength={3}
              maxLength={200}
              defaultValue={askedByTerm ? '' : q.trim()}
              placeholder="Ex.: Ponte unilateral com elástico"
              className={inputClass}
            />
          </Field>
          <Field label="Região principal">
            <select name="category" required className={inputClass}>
              {categories.map(category => (
                <option key={category.id} value={category.id}>
                  {CATEGORY_NAMES[category.name] ?? category.name}
                </option>
              ))}
            </select>
          </Field>
          {organizations.length > 1 ? (
            <Field label="Organização">
              <select name="organization" className={inputClass}>
                {organizations.map(organization => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <input type="hidden" name="organization" value={organizations[0]?.id ?? ''} />
          )}
          <Field label="Como fazer (opcional)" hint="Os passos que o paciente lê junto com o vídeo.">
            <textarea name="description" rows={3} maxLength={1500} className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit">Cadastrar e gravar o vídeo</Button>
            <p className="mt-2 text-xs text-gray-500">
              O nome entra na biblioteca de todos os profissionais do ALMOVA; o vídeo continua só da sua equipe.
            </p>
          </div>
        </form>
      </Card>

      <Card title={`Com vídeo da equipe (${recorded.length})`}>
        {recorded.length === 0 ? (
          <Empty title="Nenhum vídeo ainda">Busque um exercício e toque em “Gravar vídeo”: o celular abre a câmera.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-navy-100">
            {recorded.map(item => (
              <li key={item.id}>
                <Link href={`/pro/exercicios/${item.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-navy-700">
                  <span className="flex items-center gap-3">
                    <ExerciseThumb thumb={thumbOf(item.id)} />
                    <span className="font-medium">{item.name}</span>
                  </span>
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
