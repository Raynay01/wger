import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Button, Card, Empty, inputClass } from "@/components/ui";
import { exerciseNames, searchExercises } from "@/lib/catalog";
import { teamVideos } from "@/lib/teamVideos";

export const metadata: Metadata = { title: "Exercícios" };

export default async function ExerciseLibraryPage({
    searchParams,
}: {
    searchParams: Promise<{ q?: string }>;
}) {
    const { q = "" } = await searchParams;
    const [found, videos, names] = await Promise.all([
        searchExercises(q, 60),
        teamVideos(),
        exerciseNames(),
    ]);
    const recorded = [...videos.values()]
        .map((video) => ({
            id: video.exercise,
            name: names.get(video.exercise) ?? `Exercício ${video.exercise}`,
            video,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    return (
        <div className="flex flex-col gap-6">
            <div>
                <h1 className="text-2xl font-bold">Exercícios</h1>
                <p className="text-sm text-gray-600">
                    A biblioteca de exercícios, com os vídeos de demonstração da
                    sua equipe. Um vídeo gravado aqui aparece no treino e na
                    fisioterapia de todos os pacientes que fazem o exercício.
                </p>
            </div>

            <form className="flex gap-2" role="search">
                <input
                    name="q"
                    defaultValue={q}
                    aria-label="Buscar exercício"
                    placeholder="Buscar: agachamento, supino, ponte…"
                    className={`${inputClass} flex-1`}
                />
                <Button type="submit" variant="secondary">
                    Buscar
                </Button>
            </form>

            {q.trim().length >= 2 && (
                <Card title={`Resultados para “${q.trim()}”`}>
                    {found.length === 0 ? (
                        <Empty title="Nenhum exercício encontrado">
                            Tente outro nome, em português ou em inglês.
                        </Empty>
                    ) : (
                        <ul className="flex flex-col divide-y divide-navy-100">
                            {found.map((exercise) => (
                                <li key={exercise.id}>
                                    <Link
                                        href={`/pro/exercicios/${exercise.id}`}
                                        className="flex items-center justify-between gap-3 py-3 hover:text-navy-700"
                                    >
                                        <span className="font-medium">
                                            {exercise.name}
                                        </span>
                                        {videos.has(exercise.id) ? (
                                            <Badge tone="neon">
                                                Vídeo da equipe
                                            </Badge>
                                        ) : (
                                            <span className="text-sm text-gray-500">
                                                Gravar vídeo
                                            </span>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            )}

            <Card title={`Com vídeo da equipe (${recorded.length})`}>
                {recorded.length === 0 ? (
                    <Empty title="Nenhum vídeo ainda">
                        Busque um exercício e toque em “Gravar vídeo”: o celular
                        abre a câmera.
                    </Empty>
                ) : (
                    <ul className="flex flex-col divide-y divide-navy-100">
                        {recorded.map((item) => (
                            <li key={item.id}>
                                <Link
                                    href={`/pro/exercicios/${item.id}`}
                                    className="flex items-center justify-between gap-3 py-3 hover:text-navy-700"
                                >
                                    <span className="font-medium">
                                        {item.name}
                                    </span>
                                    <span className="text-sm text-gray-500">
                                        {item.video.uploaded_by_name}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}
