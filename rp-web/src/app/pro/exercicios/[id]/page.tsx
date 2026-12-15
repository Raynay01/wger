import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ErrorFromQuery } from '@/components/ErrorFromQuery';
import { ExerciseDemo } from '@/components/ExerciseDemo';
import { TeamVideoPlayer } from '@/components/TeamVideoPlayer';
import { Button, Card, Notice } from '@/components/ui';
import { exerciseNames } from '@/lib/catalog';
import { professionalContext } from '@/lib/roles';
import { exerciseSteps, freeMedia } from '@/lib/exerciseMedia';
import { teamVideos } from '@/lib/teamVideos';
import { userZone } from '@/lib/userZone';
import { formatDateTime } from '@/lib/zone';
import { deleteTeamVideo } from '../../actions';
import { VideoRecorder } from './VideoRecorder';

export const metadata: Metadata = { title: 'Exercício' };

export default async function ExercisePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erro?: string; enviado?: string; novo?: string }>;
}) {
  const { id } = await params;
  const { erro, enviado, novo } = await searchParams;
  const exerciseId = Number(id);
  if (!Number.isInteger(exerciseId) || exerciseId <= 0) {
    notFound();
  }
  const [names, videos, { organizations }, zone, free, steps] = await Promise.all([
    exerciseNames(),
    teamVideos([exerciseId]),
    professionalContext(),
    userZone(),
    freeMedia(),
    exerciseSteps(exerciseId),
  ]);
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
