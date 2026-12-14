'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BodyMap } from '@/components/BodyMap';
import { Button, inputClass, Notice } from '@/components/ui';
import {
  type Answer,
  type Answers,
  type Form,
  type Intake,
  type IntakeDocument,
  isEmpty,
  isVisible,
  type Question,
  type Section,
  type WarningSign,
} from '@/lib/intake';
import { removeDocument, saveAnswers, submitIntake } from './actions';

const NONE = 'nenhum';
const SAVE_DELAY = 700;

type SaveState = 'saved' | 'pending' | 'saving' | 'error';

function pill(selected: boolean) {
  return `rounded-full border px-4 py-2 text-sm font-medium transition ${
    selected
      ? 'border-navy-900 bg-navy-900 text-white'
      : 'border-navy-100 bg-white text-navy-800 hover:border-navy-700'
  }`;
}

/** The readable form of an answer, for the review step */
function readable(question: Question, value: Answer, regions: Record<string, string>): string {
  const label = (v: string) => question.options.find(o => o.value === v)?.label ?? v;
  switch (question.kind) {
    case 'single':
    case 'yesno':
      return label(String(value));
    case 'multi':
      return (value as string[]).map(label).join(', ');
    case 'body':
      return (value as string[]).map(v => regions[v] ?? v).join(', ');
    case 'grid':
      return question.rows
        .filter(row => (value as Record<string, string>)[row.value])
        .map(row => `${row.label}: ${label((value as Record<string, string>)[row.value])}`)
        .join('; ');
    case 'consent':
      return 'Concordo';
    case 'date':
      return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR');
    case 'number':
      return `${value}${question.unit ? ` ${question.unit}` : ''}`;
    case 'scale':
      return `${value} de 10`;
    default:
      return String(value);
  }
}

function ScaleInput({
  value,
  onChange,
  label,
  legend,
}: {
  value: number | undefined;
  onChange: (v: number) => void;
  label: string;
  legend: boolean;
}) {
  const color = (n: number) => (n <= 3 ? 'bg-neon-500' : n <= 6 ? 'bg-amber-400' : 'bg-red-500');
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={`size-10 rounded-xl text-sm font-bold transition ${
              value === n ? `${color(n)} text-navy-900 ring-2 ring-navy-900` : 'bg-navy-100/60 text-navy-800 hover:bg-navy-100'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      {legend && (
        <div className="flex max-w-md justify-between text-xs text-gray-500">
          <span>0 = nenhuma</span>
          <span>10 = a pior possível</span>
        </div>
      )}
    </div>
  );
}

function QuestionInput({
  question,
  value,
  regions,
  onChange,
}: {
  question: Question;
  value: Answer | undefined;
  regions: Record<string, string>;
  onChange: (value: Answer | null) => void;
}) {
  switch (question.kind) {
    case 'single':
    case 'yesno':
      return (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={question.label}>
          {question.options.map(option => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={value === option.value}
              onClick={() => onChange(value === option.value ? null : option.value)}
              className={pill(value === option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      );
    case 'multi': {
      const chosen = (value as string[] | undefined) ?? [];
      const toggle = (v: string) => {
        if (chosen.includes(v)) {
          onChange(chosen.filter(c => c !== v));
        } else {
          // "None of these" and the other options exclude each other
          onChange(v === NONE ? [NONE] : [...chosen.filter(c => c !== NONE), v]);
        }
      };
      return (
        <div className="flex flex-wrap gap-2" role="group" aria-label={question.label}>
          {question.options.map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={chosen.includes(option.value)}
              onClick={() => toggle(option.value)}
              className={pill(chosen.includes(option.value))}
            >
              {chosen.includes(option.value) && <span aria-hidden>✓ </span>}
              {option.label}
            </button>
          ))}
        </div>
      );
    }
    case 'text':
      return (
        <input
          className={inputClass}
          {...(question.id === 'whatsapp' ? { type: 'tel', inputMode: 'tel' as const, autoComplete: 'tel' } : {})}
          aria-label={question.label}
          value={(value as string) ?? ''}
          maxLength={2000}
          onChange={event => onChange(event.target.value)}
        />
      );
    case 'longtext':
      return (
        <textarea
          className={`${inputClass} min-h-24`}
          aria-label={question.label}
          value={(value as string) ?? ''}
          maxLength={2000}
          onChange={event => onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <div className="flex max-w-xs items-center gap-2">
          <input
            type="number"
            inputMode="decimal"
            className={inputClass}
            aria-label={question.label}
            min={question.min ?? undefined}
            max={question.max ?? undefined}
            step="any"
            value={value === undefined ? '' : String(value)}
            onChange={event => onChange(event.target.value === '' ? null : Number(event.target.value))}
          />
          {question.unit && <span className="text-sm text-gray-600">{question.unit}</span>}
        </div>
      );
    case 'scale':
      return (
        // The question's own hint already explains the ends of the scale
        <ScaleInput value={value as number | undefined} onChange={onChange} label={question.label} legend={!question.hint} />
      );
    case 'date':
      return (
        <input
          type="date"
          className={`${inputClass} max-w-xs`}
          aria-label={question.label}
          value={(value as string) ?? ''}
          max={new Date().toISOString().slice(0, 10)}
          onChange={event => onChange(event.target.value || null)}
        />
      );
    case 'body':
      return <BodyMap value={(value as string[]) ?? []} labels={regions} onChange={v => onChange(v.length ? v : null)} />;
    case 'grid': {
      const grid = (value as Record<string, string> | undefined) ?? {};
      return (
        <div className="flex flex-col divide-y divide-navy-100 rounded-2xl border border-navy-100">
          {question.rows.map(row => (
            <div key={row.value} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm font-medium text-navy-800">{row.label}</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={row.label}>
                {question.options.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={grid[row.value] === option.value}
                    onClick={() => onChange({ ...grid, [row.value]: option.value })}
                    className={`${pill(grid[row.value] === option.value)} px-3 py-1 text-xs`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }
    case 'consent':
      return (
        <label className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-white p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={value === true}
            onChange={event => onChange(event.target.checked ? true : null)}
          />
          <span>{question.hint || question.label}</span>
        </label>
      );
  }
}

function WarningNotice({ signs }: { signs: WarningSign[] }) {
  if (!signs.length) {
    return null;
  }
  const urgent = signs.some(s => s.level === 'urgent');
  return (
    <div
      role="alert"
      className={`rounded-2xl border p-4 text-sm ${urgent ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}
    >
      <p className="font-semibold">{urgent ? 'Atenção: procure atendimento' : 'Importante para a sua segurança'}</p>
      <ul className="mt-1 list-disc pl-5">
        {/* The same guidance can come from more than one answer */}
        {[...new Set(signs.map(s => s.text))].map(text => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs">
        Isto não é um diagnóstico. A equipe vai ler as suas respostas, mas não espere por ela numa emergência.
      </p>
    </div>
  );
}

function Documents({
  intakeId,
  documents,
  onChange,
}: {
  intakeId: string;
  documents: IntakeDocument[];
  onChange: (documents: IntakeDocument[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(files: FileList | null) {
    if (!files?.length) {
      return;
    }
    setBusy(true);
    setError('');
    let current = documents;
    for (const file of Array.from(files)) {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(`/api/anamnese/${intakeId}/documentos`, { method: 'POST', body });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = data?.file ?? data?.detail ?? data?.message;
        setError(`${file.name}: ${Array.isArray(detail) ? detail.join(' ') : detail || 'não foi possível enviar.'}`);
        break;
      }
      current = [...current, data as IntakeDocument];
      onChange(current);
    }
    setBusy(false);
  }

  async function remove(document: IntakeDocument) {
    const result = await removeDocument(intakeId, document.id);
    if (result.error) {
      setError(result.error);
    } else {
      onChange(documents.filter(d => d.id !== document.id));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-navy-100 bg-white p-6 text-center hover:border-navy-700 ${busy ? 'opacity-60' : ''}`}
      >
        <span className="font-semibold text-navy-900">{busy ? 'Enviando...' : 'Anexar arquivo'}</span>
        <span className="text-xs text-gray-500">Foto ou PDF, até 20 MB cada. Exames, laudos, encaminhamentos.</span>
        <input
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          multiple
          disabled={busy}
          onChange={event => {
            upload(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      {documents.length > 0 && (
        <ul className="flex flex-col gap-2">
          {documents.map(document => (
            <li key={document.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-2 text-sm">
              <a href={`/api/anamnese/documento/${document.id}`} target="_blank" rel="noreferrer" className="truncate underline">
                {document.kind === 'pdf' ? '📄' : '🖼️'} {document.name}
              </a>
              <button type="button" onClick={() => remove(document)} className="text-red-700 hover:underline">
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-500">
        Os arquivos ficam guardados com segurança e só a equipe que vai atender você consegue abrir. Não tem
        nenhum agora? Pode pular e mandar depois.
      </p>
    </div>
  );
}

export function IntakeWizard({ form, intake }: { form: Form; intake: Intake }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(intake.answers);
  const [documents, setDocuments] = useState<IntakeDocument[]>(intake.documents);
  const [warnings, setWarnings] = useState<WarningSign[]>(intake.warning_signs);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [blocked, setBlocked] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState(0);
  const pending = useRef<Record<string, Answer | null>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const storageKey = `anamnese-passo-${intake.id}`;

  const sections: Section[] = form.sections;
  const reviewStep = sections.length;
  const regions = form.body_regions;

  // Back to the step where the person stopped
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(storageKey));
    if (saved > 0 && saved <= reviewStep) {
      setStep(saved);
    }
  }, [storageKey, reviewStep]);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const changes = pending.current;
    if (!Object.keys(changes).length) {
      return true;
    }
    pending.current = {};
    setSaveState('saving');
    const result = await saveAnswers(intake.id, changes as Answers);
    if (!result.intake) {
      // Kept for the next attempt
      pending.current = { ...changes, ...pending.current };
      setSaveState('error');
      setMessage(result.error ?? 'Não foi possível salvar.');
      return false;
    }
    setWarnings(result.intake.warning_signs);
    setErrors(current => {
      const next = { ...current };
      for (const key of Object.keys(changes)) {
        delete next[key];
      }
      return { ...next, ...result.intake!.errors };
    });
    setSaveState(Object.keys(pending.current).length ? 'pending' : 'saved');
    setMessage('');
    return Object.keys(result.intake.errors).length === 0;
  }, [intake.id]);

  // Saves what is still pending when the page is left
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (Object.keys(pending.current).length) {
        flush();
        event.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [flush]);

  function change(question: Question, value: Answer | null) {
    setAnswers(current => {
      const next = { ...current };
      if (value === null || isEmpty(value)) {
        delete next[question.id];
      } else {
        next[question.id] = value;
      }
      return next;
    });
    setBlocked(current => current.filter(id => id !== question.id));
    pending.current[question.id] = value === null || isEmpty(value) ? null : value;
    setSaveState('pending');
    if (timer.current) {
      clearTimeout(timer.current);
    }
    // Typing waits a moment, a tap saves right away
    const typed = ['text', 'longtext', 'number'].includes(question.kind);
    timer.current = setTimeout(flush, typed ? SAVE_DELAY : 150);
  }

  function visibleQuestions(section: Section) {
    return section.questions.filter(q => isVisible(q, answers));
  }

  function goTo(next: number) {
    setStep(next);
    setBlocked([]);
    window.localStorage.setItem(storageKey, String(next));
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function nextStep() {
    const section = sections[step];
    const missing = visibleQuestions(section)
      .filter(q => q.required && isEmpty(answers[q.id]))
      .map(q => q.id);
    if (missing.length) {
      setBlocked(missing);
      document.getElementById(`q-${missing[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    await flush();
    goTo(step + 1);
  }

  async function send() {
    setSending(true);
    setMessage('');
    if (!(await flush())) {
      setSending(false);
      setMessage('Corrija as respostas marcadas antes de enviar.');
      return;
    }
    const result = await submitIntake(intake.id);
    if (result.ok) {
      window.localStorage.removeItem(storageKey);
      router.push(`/comecar/planos?servicos=${form.services.join(',')}&enviado=1`);
      return;
    }
    setSending(false);
    if (result.missing?.length) {
      const index = sections.findIndex(s => s.questions.some(q => result.missing!.includes(q.id)));
      setMessage('Faltam algumas respostas obrigatórias.');
      if (index >= 0) {
        goTo(index);
        setBlocked(result.missing);
      }
    } else {
      setMessage(result.error ?? 'Não foi possível enviar.');
    }
  }

  const progress = Math.round((step / reviewStep) * 100);
  const section = sections[step];
  const saveLabel = {
    saved: 'Salvo',
    pending: 'Salvando...',
    saving: 'Salvando...',
    error: 'Não salvo',
  }[saveState];

  return (
    <div ref={top} className="flex scroll-mt-4 flex-col gap-5">
      <div className="sticky top-0 z-10 -mx-4 bg-navy-100/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl">
        <div className="flex items-center justify-between text-xs font-medium text-navy-800">
          <span>
            {step < reviewStep ? `Etapa ${step + 1} de ${reviewStep}: ${section.title}` : 'Revisão final'}
          </span>
          <span aria-live="polite" className={saveState === 'error' ? 'text-red-700' : 'text-gray-600'}>
            {saveLabel}
          </span>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Progresso da anamnese"
        >
          <div className="h-full rounded-full bg-neon-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <WarningNotice signs={warnings} />
      {message && <Notice tone="error">{message}</Notice>}

      {step < reviewStep ? (
        <section className="flex flex-col gap-6" aria-labelledby="titulo-etapa">
          <header>
            <h2 id="titulo-etapa" className="text-2xl font-bold text-navy-900">
              {section.title}
            </h2>
            {section.intro && <p className="mt-1 text-sm text-gray-600">{section.intro}</p>}
          </header>
          {visibleQuestions(section).map(question => (
            <div
              key={question.id}
              id={`q-${question.id}`}
              className={`flex scroll-mt-24 flex-col gap-2 ${blocked.includes(question.id) ? 'rounded-2xl ring-2 ring-red-400 ring-offset-4' : ''}`}
            >
              {question.kind !== 'consent' && (
                <p className="font-medium text-navy-900">
                  {question.label}
                  {!question.required && <span className="ml-2 text-xs font-normal text-gray-500">opcional</span>}
                </p>
              )}
              {question.hint && question.kind !== 'consent' && <p className="-mt-1 text-xs text-gray-500">{question.hint}</p>}
              <QuestionInput
                question={question}
                value={answers[question.id]}
                regions={regions}
                onChange={value => change(question, value)}
              />
              {blocked.includes(question.id) && <p className="text-sm text-red-700">Responda para continuar.</p>}
              {errors[question.id] && <p className="text-sm text-red-700">Resposta não aceita: {errors[question.id]}.</p>}
            </div>
          ))}
          {section.documents && <Documents intakeId={intake.id} documents={documents} onChange={setDocuments} />}
        </section>
      ) : (
        <section className="flex flex-col gap-4" aria-labelledby="titulo-revisao">
          <header>
            <h2 id="titulo-revisao" className="text-2xl font-bold text-navy-900">
              Confira antes de enviar
            </h2>
            <p className="mt-1 text-sm text-gray-600">Toque em &quot;Editar&quot; para mudar alguma resposta.</p>
          </header>
          {sections.map((s, index) => {
            const answered = visibleQuestions(s).filter(q => !isEmpty(answers[q.id]));
            const files = s.documents ? documents : [];
            return (
              <div key={s.id} className="rounded-2xl border border-navy-100 bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-navy-900">{s.title}</h3>
                  <button type="button" onClick={() => goTo(index)} className="text-sm font-semibold text-navy-700 underline">
                    Editar
                  </button>
                </div>
                {answered.length || files.length ? (
                  <dl className="mt-2 flex flex-col gap-2 text-sm">
                    {answered.map(q => (
                      <div key={q.id}>
                        <dt className="text-gray-500">{q.kind === 'consent' ? 'Consentimento' : q.label}</dt>
                        <dd className="text-navy-900">{readable(q, answers[q.id], regions)}</dd>
                      </div>
                    ))}
                    {files.length > 0 && (
                      <div>
                        <dt className="text-gray-500">Arquivos</dt>
                        <dd className="text-navy-900">{files.map(f => f.name).join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="mt-2 text-sm text-gray-500">Nada preenchido.</p>
                )}
              </div>
            );
          })}
        </section>
      )}

      <nav className="flex items-center justify-between gap-3 border-t border-navy-100 pt-4">
        <Button type="button" variant="ghost" onClick={() => goTo(step - 1)} disabled={step === 0 || sending}>
          Voltar
        </Button>
        {step < reviewStep ? (
          <Button type="button" onClick={nextStep}>
            {step === reviewStep - 1 ? 'Revisar' : 'Próximo'}
          </Button>
        ) : (
          <Button type="button" variant="secondary" onClick={send} disabled={sending}>
            {sending ? 'Enviando...' : 'Enviar anamnese'}
          </Button>
        )}
      </nav>
    </div>
  );
}
