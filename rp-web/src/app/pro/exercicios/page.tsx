import type { Metadata } from 'next';
import Link from 'next/link';
import { ErrorFromQuery } from '@/components/ErrorFromQuery';
import { ExerciseSearchBox } from '@/components/ExerciseSearchBox';
import { ExerciseThumb } from '@/components/ExerciseThumb';
import { Badge, Button, Card, Empty, Field, inputClass } from '@/components/ui';
import { api } from '@/lib/api';
import { exerciseNames, powerliftingExercises, rehabExercises, searchExercises, strengthExercises } from '@/lib/catalog';
import { LIFT_FILTERS } from '@/lib/powerlifting';
import { freeMedia } from '@/lib/exerciseMedia';
import { normalizeName, rehabGroupsAskedBy, type RehabGroup } from '@/lib/rehabGroups';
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

/** Tabs of the library */
const TABS: { key: string; label: string; groups: RehabGroup[] }[] = [
  { key: 'musculacao', label: 'Musculação', groups: [] },
  { key: 'powerlifting', label: 'Powerlifting', groups: [] },
  { key: 'fisioterapia', label: 'Fisioterapia', groups: ['liberacao'] },
  { key: 'alongamento', label: 'Alongamento e mobilidade', groups: ['alongamento', 'mobilidade'] },
  { key: 'estabilidade', label: 'Ativação e estabilidade', groups: ['estabilidade'] },
];

const STRENGTH_SHOWN = 80;

export default async function ExerciseLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; grupo?: string; regiao?: string; mov?: string; erro?: string }>;
}) {
  const { q = '', grupo, regiao, mov, erro } = await searchParams;
  // Old links to the mobility group open the joined tab
  const chosenGroup = grupo === 'mobilidade' ? 'alongamento' : grupo;
  // Searching "fisioterapia" or "reabilitação" opens the physiotherapy tab
  const askedByTerm = rehabGroupsAskedBy(normalizeName(q.trim())).length > 0;
  const tab = TABS.find(t => t.key === (askedByTerm ? 'fisioterapia' : chosenGroup));
  const region = Number(regiao) || undefined;
  const categories = await api<{ results: { id: number; name: string }[] }>('exercisecategory/', { query: { limit: 50 } }).then(page => page.results);
  // Cardio (running, rowing, cycling) is not strength training
  const cardio = categories.find(category => category.name === 'Cardio')?.id;
  const [found, videos, names, free, tabList, { organizations }] = await Promise.all([
    searchExercises(q, 60),
    teamVideos(),
    exerciseNames(),
    freeMedia(),
    !tab
      ? Promise.resolve([])
      : tab.key === 'musculacao'
        ? strengthExercises(region, cardio)
        : tab.key === 'powerlifting'
          ? powerliftingExercises(mov)
          : rehabExercises(tab.groups),
    professionalContext(),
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
  const hasMedia = (id: number) => videos.has(id) || free.videos.has(id) || free.images.has(id);
  const withMediaFirst = <T extends { id: number }>(list: T[]) => [...list.filter(e => hasMedia(e.id)), ...list.filter(e => !hasMedia(e.id))];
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

      <ExerciseSearchBox key={q} initial={q} />

      <nav aria-label="Tipos de exercício" className="flex flex-wrap gap-2">
        {TABS.map(t => (
          <Link key={t.key} href={`/pro/exercicios?grupo=${t.key}`} className={chip(tab?.key === t.key)}>
            {t.label}
          </Link>
        ))}
        {tab && (
          <Link href="/pro/exercicios" className="px-2 py-1.5 text-sm text-gray-600 underline">
            Limpar
          </Link>
        )}
      </nav>

      {tab?.key === 'musculacao' && (
        <nav aria-label="Regiões" className="flex flex-wrap gap-2">
          <Link href="/pro/exercicios?grupo=musculacao" className={chip(!region)}>
            Todas
          </Link>
          {categories
            .filter(category => category.name !== 'Cardio')
            .map(category => (
              <Link key={category.id} href={`/pro/exercicios?grupo=musculacao&regiao=${category.id}`} className={chip(region === category.id)}>
                {CATEGORY_NAMES[category.name] ?? category.name}
              </Link>
            ))}
        </nav>
      )}

      {tab?.key === 'powerlifting' && (
        <nav aria-label="Movimentos" className="flex flex-wrap gap-2">
          <Link href="/pro/exercicios?grupo=powerlifting" className={chip(!LIFT_FILTERS.some(f => f.key === mov))}>
            Todos
          </Link>
          {LIFT_FILTERS.map(filter => (
            <Link key={filter.key} href={`/pro/exercicios?grupo=powerlifting&mov=${filter.key}`} className={chip(mov === filter.key)}>
              {filter.label}
            </Link>
          ))}
        </nav>
      )}

      {tab && (
        <Card title={`${tab.label} (${tabList.length})`}>
          {tabList.length === 0 ? (
            <Empty title="Nenhum exercício aqui">Busque pelo nome ou cadastre o exercício da sua equipe abaixo.</Empty>
          ) : (
            <>
              <ul className="flex flex-col divide-y divide-navy-100">
                {(tab.key === 'musculacao' ? withMediaFirst(tabList).slice(0, STRENGTH_SHOWN) : tabList).map(exercise => (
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
              {tab.key === 'musculacao' && tabList.length > STRENGTH_SHOWN && (
                <p className="mt-3 text-sm text-gray-600">
                  Mostrando {STRENGTH_SHOWN} de {tabList.length}, primeiro os que têm vídeo ou foto. Escolha uma região ou busque pelo nome.
                </p>
              )}
            </>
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
