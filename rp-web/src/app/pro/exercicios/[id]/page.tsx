import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ErrorFromQuery } from '@/components/ErrorFromQuery';
import { ExerciseDemo } from '@/components/ExerciseDemo';
import { TeamVideoPlayer } from '@/components/TeamVideoPlayer';
import { Button, Card, Field, inputClass, Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { exerciseNames } from '@/lib/catalog';
import { professionalContext } from '@/lib/roles';
import { exerciseSteps, freeMedia } from '@/lib/exerciseMedia';
import { teamVideos } from '@/lib/teamVideos';
import { userZone } from '@/lib/userZone';
import { formatDateTime } from '@/lib/zone';
import type { Paginated, Relationship } from '@/lib/types';
import { WEEKDAYS } from '@/lib/weekdays';
import { addExerciseToPatient, deleteTeamVideo } from '../../actions';
import { VideoRecorder } from './VideoRecorder';

export const metadata: Metadata = { title: 'Exercício' };

export default async function ExercisePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; enviado?: string; novo?: string; adicionado?: string }>;
}) {
  const { id } = await params;
  const { erro, enviado, novo, adicionado } = await searchParams;
  const exerciseId = Number(id);
  if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
    notFound();
  }
  const [names, videos, { organizations }, zone, free, steps, relationships] = await Promise.all([
    exerciseNames(),
    teamVideos([exerciseId]),
    professionalContext(),
    userZone(),
    freeMedia(),
    exerciseSteps(exerciseId),
    api<Paginated<Relationship>>('care-relationship/', { query: { role: 'professional', discipline: 'training', status: 'active', limit: 200 } }),
  ]);
  const students = relationships.results
    .map(r => ({ id: r.id, name: r.patient_name || r.invited_email }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const [addedRel, addedRoutine, addedDay] = (adicionado ?? '').split(':');
  const addedName = students.find(s => s.id === addedRel)?.name;
  const here = `/pro/exercicios/${exerciseId}`;
  const name = names.get(exerciseId);
  if (!name) {
    notFound();
  }
  const video = videos.get(exerciseId);
  const freeVideo = free.videos.get(exerciseId);
  const freeImage = free.images.get(exerciseId);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <Link href="/pro/exercicios" className="text-sm text-navy-700 underline">
          ← Exercícios
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{name}</h1>
      </div>
      <ErrorFromQuery erro={erro} />
      {novo && <Notice tone="success">Exercício cadastrado na biblioteca. Agora grave o vídeo da equipe.</Notice>}
      {enviado && <Notice tone="success">Vídeo salvo. Ele já aparece para os pacientes que fazem este exercício.</Notice>}

      {addedRoutine && (
        <Notice tone="success">
          Adicionado ao treino de {addedName ?? 'aluno'} na {WEEKDAYS[Number(addedDay) - 1]?.toLowerCase()}.{' '}
          <Link href={`/pro/pacientes/${addedRel}/treino/${addedRoutine}`} className="underline">
            Ver o treino
          </Link>
        </Notice>
      )}

      <Card title="Adicionar ao treino de um aluno">
        {students.length === 0 ? (
          <p className="text-sm text-gray-600">
            Você ainda não tem alunos de treino ativos. Convide um em{' '}
            <Link href="/pro" className="underline">
              Pacientes
            </Link>
            .
          </p>
        ) : (
          <form action={addExerciseToPatient} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="exercise" value={exerciseId} />
            <input type="hidden" name="back" value={here} />
            <Field label="Aluno">
              <select name="relationship" required defaultValue={addedRel || ''} className={inputClass}>
                <option value="" disabled>
                  Escolha o aluno
                </option>
                {students.map(student => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Dia da semana">
              <select name="weekday" required defaultValue={addedDay || ''} className={inputClass}>
                <option value="" disabled>
                  Escolha o dia
                </option>
                {WEEKDAYS.map((day, index) => (
                  <option key={day} value={index + 1}>
                    {day}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <Field label="Séries">
                <input name="sets" type="number" min="1" inputMode="numeric" placeholder="3" className={inputClass} />
              </Field>
              <Field label="Repetições">
                <input name="repetitions" type="number" min="1" inputMode="numeric" placeholder="10" className={inputClass} />
              </Field>
              <Field label="Descanso (s)">
                <input name="rest" type="number" min="0" inputMode="numeric" placeholder="90" className={inputClass} />
              </Field>
              <Field label="Carga (kg)">
                <input name="weight" type="number" min="0" step="0.5" inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="% de 1RM">
                <input name="percent" type="number" min="1" max="120" inputMode="numeric" placeholder="75" className={inputClass} />
              </Field>
              <Field label="RPE">
                <input name="rpe" type="number" min="1" max="10" step="0.5" inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="RIR">
                <input name="rir" type="number" min="0" max="10" step="0.5" inputMode="decimal" className={inputClass} />
              </Field>
              <Field label="Cadência">
                <input name="tempo" placeholder="3-0-1-0" className={inputClass} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Observação (opcional)">
                <input name="comment" placeholder="Ex.: pausa de 1 s no peito" className={inputClass} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="publish" defaultChecked /> Liberar para o aluno agora
            </label>
            <div className="sm:col-span-2">
              <Button type="submit">Adicionar ao treino</Button>
            </div>
          </form>
        )}
      </Card>

      {video && (
        <Card title="Vídeo da equipe">
          <TeamVideoPlayer video={video} open label="Vídeo" />
          <p className="mt-2 text-xs text-gray-500">
            Enviado por {video.uploaded_by_name || 'alguém da equipe'} em {formatDateTime(video.updated, zone)}
          </p>
          <form action={deleteTeamVideo} className="mt-3">
            <input type="hidden" name="id" value={video.id} />
            <input type="hidden" name="back" value={`/pro/exercicios/${exerciseId}`} />
            <Button type="submit" variant="ghost" className="border border-navy-100 text-red-700">
              Apagar o vídeo
            </Button>
          </form>
        </Card>
      )}

      {(freeVideo || freeImage) && (
        <Card title="Foto e vídeo gratuitos">
          <p className="text-sm text-gray-600">
            {video ? 'Os pacientes veem o vídeo da equipe; estes ficam de reserva.' : 'Os pacientes veem estes até a equipe gravar o próprio vídeo.'}
          </p>
          {freeVideo && <ExerciseDemo demo={{ kind: 'video', src: freeVideo.src, team: false, credit: freeVideo.credit }} open />}
          {freeImage && <ExerciseDemo demo={{ kind: 'image', src: freeImage.src, team: false, credit: freeImage.credit }} open />}
        </Card>
      )}

      {steps && (
        <Card title="Como fazer">
          <p className="whitespace-pre-line text-sm text-gray-700">{steps}</p>
        </Card>
      )}

      {organizations.length === 0 ? (
        <Notice>Para gravar vídeos, crie a sua organização em Configurações.</Notice>
      ) : (
        <Card title={video ? 'Gravar um vídeo novo (substitui o atual)' : 'Gravar o vídeo deste exercício'}>
          <VideoRecorder
            exercise={exerciseId}
            organizations={organizations.map(o => ({
              id: o.id,
              name: o.name,
            }))}
          />
        </Card>
      )}
    </div>
  );
}
