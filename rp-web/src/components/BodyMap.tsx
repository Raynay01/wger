'use client';

/**
 * Body regions to tap on a front and a back view. Region ids match
 * BODY_REGIONS in wger/intake/questionnaire.py. The front view is drawn facing
 * the viewer, so the person's right side is on the left of the picture.
 */

type Shape =
  | { id: string; kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { id: string; kind: 'rect'; x: number; y: number; w: number; h: number; r?: number };

const e = (id: string, cx: number, cy: number, rx: number, ry: number): Shape => ({ id, kind: 'ellipse', cx, cy, rx, ry });
const r = (id: string, x: number, y: number, w: number, h: number, radius = 8): Shape => ({
  id,
  kind: 'rect',
  x,
  y,
  w,
  h,
  r: radius,
});

/** The shapes of one side, with the ids of the region on the left and right of the picture */
function limbs(left: string, right: string, upperLeg: string, lowerLeg: string): Shape[] {
  return [
    e(`ombro_${left}`, 64, 86, 15, 12),
    e(`ombro_${right}`, 136, 86, 15, 12),
    r(`braco_${left}`, 44, 98, 18, 52),
    r(`braco_${right}`, 138, 98, 18, 52),
    e(`cotovelo_${left}`, 53, 159, 10, 9),
    e(`cotovelo_${right}`, 147, 159, 10, 9),
    r(`punho_mao_${left}`, 40, 170, 18, 60),
    r(`punho_mao_${right}`, 142, 170, 18, 60),
    r(`${upperLeg}_${left}`, 76, 216, 22, 66, 9),
    r(`${upperLeg}_${right}`, 102, 216, 22, 66, 9),
    e(`joelho_${left}`, 87, 293, 11, 10),
    e(`joelho_${right}`, 113, 293, 11, 10),
    r(`${lowerLeg}_${left}`, 78, 305, 19, 64),
    r(`${lowerLeg}_${right}`, 103, 305, 19, 64),
    r(`tornozelo_pe_${left}`, 72, 371, 25, 20, 6),
    r(`tornozelo_pe_${right}`, 103, 371, 25, 20, 6),
  ];
}

const FRONT: Shape[] = [
  e('cabeca', 100, 34, 21, 26),
  r('pescoco', 90, 60, 20, 14, 5),
  r('peito', 76, 76, 48, 48, 10),
  r('abdome', 78, 126, 44, 52),
  r('quadril_d', 76, 180, 23, 34),
  r('quadril_e', 101, 180, 23, 34),
  // Facing the viewer: the person's right ("d") is on the left of the picture
  ...limbs('d', 'e', 'coxa', 'perna'),
];

const BACK: Shape[] = [
  e('cabeca', 100, 34, 21, 26),
  r('cervical', 90, 60, 20, 14, 5),
  r('toracica', 76, 76, 48, 56, 10),
  r('lombar', 78, 134, 44, 44),
  r('gluteo_e', 76, 180, 23, 34),
  r('gluteo_d', 101, 180, 23, 34),
  // Seen from behind: the person's left ("e") is on the left of the picture
  ...limbs('e', 'd', 'posterior_coxa', 'panturrilha'),
];

function Figure({
  title,
  shapes,
  leftSide,
  selected,
  labels,
  onToggle,
}: {
  title: string;
  shapes: Shape[];
  leftSide: string;
  selected: string[];
  labels: Record<string, string>;
  onToggle: (id: string) => void;
}) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <figcaption className="text-sm font-semibold text-navy-800">{title}</figcaption>
      <svg viewBox="0 0 200 400" className="h-80 w-auto" role="group" aria-label={`Corpo, ${title.toLowerCase()}`}>
        {shapes.map(shape => {
          const on = selected.includes(shape.id);
          const props = {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': on,
            'aria-label': labels[shape.id] ?? shape.id,
            'data-region': shape.id,
            onClick: () => onToggle(shape.id),
            onKeyDown: (event: React.KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onToggle(shape.id);
              }
            },
            className: `cursor-pointer stroke-white stroke-2 transition-colors focus:outline-none focus-visible:stroke-navy-900 ${
              on ? 'fill-red-500 hover:fill-red-600' : 'fill-navy-100 hover:fill-neon-500'
            }`,
          };
          return shape.kind === 'ellipse' ? (
            <ellipse key={shape.id} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...props}>
              <title>{labels[shape.id]}</title>
            </ellipse>
          ) : (
            <rect key={shape.id} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} {...props}>
              <title>{labels[shape.id]}</title>
            </rect>
          );
        })}
      </svg>
      <span className="flex w-40 justify-between text-xs text-gray-500" aria-hidden>
        <span>{leftSide === 'd' ? 'Direita' : 'Esquerda'}</span>
        <span>{leftSide === 'd' ? 'Esquerda' : 'Direita'}</span>
      </span>
    </figure>
  );
}

export function BodyMap({
  value,
  labels,
  onChange,
}: {
  value: string[];
  labels: Record<string, string>;
  onChange: (regions: string[]) => void;
}) {
  // Kept in the order of the server's list, like the stored answer
  const order = Object.keys(labels);
  function toggle(id: string) {
    const next = value.includes(id) ? value.filter(v => v !== id) : [...value, id];
    onChange(order.filter(region => next.includes(region)));
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">Toque nas regiões onde sente dor. Pode marcar mais de uma.</p>
      <div className="flex flex-wrap justify-center gap-6 rounded-2xl bg-navy-100/40 p-4">
        <Figure title="Frente" shapes={FRONT} leftSide="d" selected={value} labels={labels} onToggle={toggle} />
        <Figure title="Costas" shapes={BACK} leftSide="e" selected={value} labels={labels} onToggle={toggle} />
      </div>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Regiões marcadas">
          {value.map(id => (
            <li key={id}>
              <button
                type="button"
                onClick={() => toggle(id)}
                className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-200"
                aria-label={`Desmarcar ${labels[id]}`}
              >
                {labels[id]} <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-navy-700">Prefiro escolher numa lista</summary>
        <div className="mt-2 grid gap-1 sm:grid-cols-2">
          {order.map(id => (
            <label key={id} className="flex items-center gap-2">
              <input type="checkbox" checked={value.includes(id)} onChange={() => toggle(id)} />
              {labels[id]}
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
