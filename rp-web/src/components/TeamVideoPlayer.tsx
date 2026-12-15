import type { TeamVideo } from "@/lib/teamVideos";

/** The team's demonstration video of an exercise, loaded only when opened */
export function TeamVideoPlayer({
    video,
    open = false,
    label = "Ver vídeo da equipe",
}: {
    video: TeamVideo;
    open?: boolean;
    label?: string;
}) {
    const src = `/api/videos-exercicio/${video.id}`;
    return (
        <details open={open} className="group mt-2">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-navy-700 underline">
                <span aria-hidden>▶</span> {label}
            </summary>
            <video
                src={src}
                controls
                preload="metadata"
                playsInline
                className="mt-2 max-h-96 w-full max-w-sm rounded-xl bg-black"
            >
                <a href={src}>Abrir o vídeo</a>
            </video>
            {video.note && (
                <p className="mt-1 text-sm text-gray-700">{video.note}</p>
            )}
        </details>
    );
}
