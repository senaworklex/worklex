import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  Sparkles,
  Puzzle,
  Link2,
  AlertTriangle,
} from 'lucide-react';
import {
  GrammarExercise,
  GrammarEvalResult,
  GrammarSubtype,
  evaluateGrammarExercise,
} from '../../services/practiceService';

interface Props {
  exercises: GrammarExercise[];
  onExerciseCompleted?: (exerciseId: string, score: number) => void;
}

const SUBTYPE_META: Record<GrammarSubtype, { label: string; icon: React.ReactNode }> = {
  sentence_building: { label: 'Sentence Building', icon: <Puzzle className="w-3.5 h-3.5" /> },
  matching: { label: 'Matching Técnico', icon: <Link2 className="w-3.5 h-3.5" /> },
  error_identification: { label: 'Error Identification', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
};

const LEVEL_BADGE: Record<string, string> = {
  basic: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  intermediate: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  advanced: 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300',
};

const LEVEL_TEXT: Record<string, string> = {
  basic: 'Básico (A1–A2)',
  intermediate: 'Intermedio (B1)',
  advanced: 'Avanzado (B2)',
};

function SentenceBuilderCard({
  exercise,
  onComplete,
}: {
  exercise: GrammarExercise;
  onComplete: (score: number) => void;
}) {
  const sourceTokens = exercise.tokens || [];
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [result, setResult] = useState<GrammarEvalResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const assembled = selectedIndices.map((idx) => sourceTokens[idx]).join(' ');

  const toggleAdd = (idx: number) => {
    if (selectedIndices.includes(idx)) return;
    setSelectedIndices((prev) => [...prev, idx]);
    setResult(null);
  };

  const removeAt = (pos: number) => {
    setSelectedIndices((prev) => prev.filter((_, i) => i !== pos));
    setResult(null);
  };

  const reset = () => {
    setSelectedIndices([]);
    setResult(null);
  };

  const handleCheck = async () => {
    if (!selectedIndices.length) return;
    setSubmitting(true);
    try {
      const res = await evaluateGrammarExercise({
        exercise_id: exercise.id,
        sentence: assembled,
      });
      setResult(res);
      onComplete(res.score);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="min-h-[60px] p-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 flex flex-wrap gap-2 items-center">
        {selectedIndices.length === 0 ? (
          <span className="text-xs text-slate-400">
            Haz clic en los bloques de palabras inferiores para armar la oración técnica...
          </span>
        ) : (
          selectedIndices.map((tokenIdx, pos) => (
            <button
              key={`${tokenIdx}-${pos}`}
              type="button"
              onClick={() => removeAt(pos)}
              className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-[#00324D] text-white hover:bg-[#00466b] transition-colors cursor-pointer shadow-xs"
              title="Clic para devolver este bloque"
            >
              {sourceTokens[tokenIdx]}
            </button>
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {sourceTokens.map((token, idx) => {
          const used = selectedIndices.includes(idx);
          return (
            <button
              key={`${token}-${idx}`}
              type="button"
              disabled={used}
              onClick={() => toggleAdd(idx)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
                used
                  ? 'opacity-30 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:border-[#39A900] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer'
              }`}
            >
              {token}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleCheck}
          disabled={submitting || selectedIndices.length !== sourceTokens.length}
          className="px-4 py-2 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Verificando...' : 'Verificar oración'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reiniciar
        </button>
      </div>

      {result && <FeedbackBox result={result} />}
    </div>
  );
}

function MatchingCard({
  exercise,
  onComplete,
}: {
  exercise: GrammarExercise;
  onComplete: (score: number) => void;
}) {
  const pairs = exercise.pairs || [];
  const shuffledDefinitions = useMemo(() => {
    const items = pairs.map((p) => p.right);
    // Orden determinista distinto al orden original para evitar alineación 1:1 directa
    return items.slice().sort((a, b) => a.length - b.length || a.localeCompare(b));
  }, [pairs]);

  const [matches, setMatches] = useState<Record<string, string>>({});
  const [result, setResult] = useState<GrammarEvalResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allSelected = pairs.length > 0 && pairs.every((p) => Boolean(matches[p.id]));

  const handleCheck = async () => {
    setSubmitting(true);
    try {
      const res = await evaluateGrammarExercise({
        exercise_id: exercise.id,
        matches,
      });
      setResult(res);
      onComplete(res.score);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {pairs.map((pair) => {
        const detail = result?.details?.find((d) => d.pair_id === pair.id);
        return (
          <div
            key={pair.id}
            className={`p-3 rounded-xl border transition-colors ${
              detail
                ? detail.is_correct
                  ? 'border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/20'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
            }`}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-4 font-semibold text-sm text-slate-900 dark:text-white">
                {pair.left}
              </div>
              <div className="md:col-span-8">
                <select
                  value={matches[pair.id] || ''}
                  onChange={(e) => {
                    setMatches((prev) => ({ ...prev, [pair.id]: e.target.value }));
                    setResult(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#39A900]"
                >
                  <option value="">Selecciona función, causa o impacto...</option>
                  {shuffledDefinitions.map((def, idx) => (
                    <option key={idx} value={def}>
                      {def}
                    </option>
                  ))}
                </select>
                {detail && !detail.is_correct && (
                  <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">
                    Correcta: <span className="font-semibold">{detail.expected}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleCheck}
          disabled={submitting || !allSelected}
          className="px-4 py-2 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Evaluando...' : 'Comprobar emparejamiento'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMatches({});
            setResult(null);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Limpiar
        </button>
      </div>

      {result && <FeedbackBox result={result} />}
    </div>
  );
}

function ErrorIdentificationCard({
  exercise,
  onComplete,
}: {
  exercise: GrammarExercise;
  onComplete: (score: number) => void;
}) {
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<GrammarEvalResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCheck = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await evaluateGrammarExercise({
        exercise_id: exercise.id,
        selected_option: selected,
      });
      setResult(res);
      onComplete(res.score);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800/60">
        <p className="text-xs uppercase font-bold tracking-wider text-amber-800 dark:text-amber-300 mb-1">
          Oración con error gramatical
        </p>
        <p className="text-base font-medium text-slate-900 dark:text-white leading-relaxed">
          {exercise.sentence}
        </p>
        {exercise.error_segment && (
          <p className="mt-2 text-xs text-amber-900 dark:text-amber-200">
            Segmento a corregir:{' '}
            <span className="px-2 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900/70 font-mono font-bold">
              {exercise.error_segment}
            </span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {(exercise.options || []).map((opt) => {
          const isPicked = selected === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setSelected(opt);
                setResult(null);
              }}
              className={`text-left px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                isPicked
                  ? 'border-[#39A900] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 ring-2 ring-[#39A900]/30'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-slate-400'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleCheck}
        disabled={submitting || !selected}
        className="px-4 py-2 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <CheckCircle2 className="w-4 h-4" />
        {submitting ? 'Verificando...' : 'Confirmar corrección'}
      </button>

      {result && (
        <div className="space-y-2">
          <FeedbackBox result={result} />
          {result.corrected_sentence && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs text-slate-700 dark:text-slate-200">
              <span className="font-bold">Oración corregida: </span>
              {result.corrected_sentence}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FeedbackBox({ result }: { result: GrammarEvalResult }) {
  return (
    <div
      className={`p-3.5 rounded-xl border text-sm ${
        result.is_correct
          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
      }`}
    >
      <div className="flex items-start gap-2">
        {result.is_correct ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        ) : (
          <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        )}
        <div className="space-y-1">
          <p className="font-semibold">{result.feedback}</p>
          <p className="text-xs opacity-90">{result.explanation}</p>
        </div>
      </div>
    </div>
  );
}

export const GrammarPracticePanel: React.FC<Props> = ({ exercises, onExerciseCompleted }) => {
  const [subtypeFilter, setSubtypeFilter] = useState<'all' | GrammarSubtype>('all');

  const filtered = useMemo(() => {
    if (subtypeFilter === 'all') return exercises;
    return exercises.filter((e) => e.subtype === subtypeFilter);
  }, [exercises, subtypeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'sentence_building', 'matching', 'error_identification'] as const).map((sub) => (
          <button
            key={sub}
            type="button"
            onClick={() => setSubtypeFilter(sub)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              subtypeFilter === sub
                ? 'bg-[#00324D] text-white border-[#00324D]'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
            }`}
          >
            {sub !== 'all' && SUBTYPE_META[sub].icon}
            {sub === 'all' ? `Todos (${exercises.length})` : SUBTYPE_META[sub].label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 text-sm">
          No hay ejercicios de gramática para el filtro seleccionado. Prueba cambiar el nivel o el subtipo.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {filtered.map((ex) => (
            <article
              key={ex.id}
              className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {SUBTYPE_META[ex.subtype].icon}
                      {SUBTYPE_META[ex.subtype].label}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        LEVEL_BADGE[ex.level] || ''
                      }`}
                    >
                      {LEVEL_TEXT[ex.level] || ex.level}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {ex.grammar_topic}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {ex.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    {ex.instruction}
                  </p>
                </div>
              </div>

              {ex.subtype === 'sentence_building' && (
                <SentenceBuilderCard
                  exercise={ex}
                  onComplete={(score) => onExerciseCompleted?.(ex.id, score)}
                />
              )}
              {ex.subtype === 'matching' && (
                <MatchingCard
                  exercise={ex}
                  onComplete={(score) => onExerciseCompleted?.(ex.id, score)}
                />
              )}
              {ex.subtype === 'error_identification' && (
                <ErrorIdentificationCard
                  exercise={ex}
                  onComplete={(score) => onExerciseCompleted?.(ex.id, score)}
                />
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
