import type { Demo } from '@/lib/exerciseDemo';

/** The demonstration of an exercise, loaded only when opened */
export function ExerciseDemo({ demo, open = false }: { demo: Demo; open?: boolean }) {
  const label = demo.kind === 'image' ? 'Ver imagem' : demo.team ? 'Ver vídeo da equipe' : 'Ver vídeo';
  return (
    <details open={open} className="group mt-2">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-navy-700 underline">
        <span aria-hidden>{demo.kind === 'image' ? '🖼' : '▶'}</span> {label}
      </summary>
      {demo.kind === 'video' ? (
        <video src={demo.src} controls preload="metadata" playsInline className="mt-2 max-h-96 w-full max-w-sm rounded-xl bg-black">
          <a href={demo.src}>Abrir o vídeo</a>
        </video>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={demo.src} alt="" loading="lazy" className="mt-2 max-h-80 w-full max-w-sm rounded-xl bg-white object-contain" />
      )}
      {demo.note && <p className="mt-1 text-sm text-gray-700">{demo.note}</p>}
      {demo.credit && <p className="mt-1 text-xs text-gray-500">Crédito: {demo.credit} (wger.de)</p>}
    </details>
  );
}
