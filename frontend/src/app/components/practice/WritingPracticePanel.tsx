import React, { useState } from 'react';
import {
  PenTool,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  WritingPrompt,
  WritingEvalResult,
  evaluateWritingPrompt,
} from '../../services/practiceService';

interface Props {
  prompts: WritingPrompt[];
  onWritingCompleted?: (promptId: string, score: number) => void;
}

const LEVEL_BADGE: Record<string, string> = {
  basic: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  intermediate: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  advanced: 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300',
};

const LEVEL_TEXT: Record<string, string> = {
  basic: 'Nivel Básico (A1–A2)',
  intermediate: 'Nivel Intermedio (B1)',
  advanced: 'Nivel Avanzado (B2)',
};

function WritingCard({
  prompt,
  onComplete,
}: {
  prompt: WritingPrompt;
  onComplete: (score: number) => void;
}) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<WritingEvalResult | null>(null);
  const [showModel, setShowModel] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wordCount = text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const handleEvaluate = async () => {
    if (!text.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await evaluateWritingPrompt(prompt.id, text);
      setResult(res);
      onComplete(res.score);
    } catch (err: any) {
      setError(err?.message || 'No se pudo evaluar el texto en este momento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              LEVEL_BADGE[prompt.level] || ''
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            {LEVEL_TEXT[prompt.level] || prompt.level}
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Enfoque: {prompt.grammar_focus}
          </span>
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{prompt.title}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">{prompt.scenario}</p>
      </div>

      <ul className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 list-disc list-inside">
        {prompt.instructions.map((ins, i) => (
          <li key={i}>{ins}</li>
        ))}
      </ul>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            Tu redacción técnica en inglés:
          </span>
          <span
            className={`font-mono font-bold ${
              wordCount >= prompt.min_words && wordCount <= prompt.max_words
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {wordCount} palabras (meta: {prompt.min_words}–{prompt.max_words})
          </span>
        </div>
        <textarea
          rows={5}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          placeholder="Write your technical paragraph in English here..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#39A900] resize-y"
        />
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleEvaluate}
          disabled={submitting || wordCount === 0}
          className="px-4 py-2 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Revisando redacción...' : 'Evaluar escritura guiada'}
        </button>
        <button
          type="button"
          onClick={() => setShowModel((prev) => !prev)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {showModel ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {showModel ? 'Ocultar ejemplo modelo' : 'Ver ejemplo modelo'}
        </button>
        <button
          type="button"
          onClick={() => {
            setText('');
            setResult(null);
            setError(null);
          }}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Limpiar
        </button>
      </div>

      {showModel && (
        <div className="p-4 rounded-xl bg-[#00324D]/5 dark:bg-sky-950/30 border border-[#00324D]/20 dark:border-sky-800/60 text-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-[#00324D] dark:text-sky-300 mb-1">
            Respuesta modelo de referencia
          </p>
          <p className="text-slate-800 dark:text-slate-200 italic leading-relaxed">
            {prompt.model_answer}
          </p>
        </div>
      )}

      {result && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Retroalimentación Formativa — {result.score}% ({result.passed_criteria}/{result.total_criteria} criterios)
            </p>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {result.word_count} palabras · {result.sentence_count} oraciones
            </span>
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-200">{result.feedback}</p>

          <div className="space-y-2">
            {result.checklist.map((item) => (
              <div
                key={item.id}
                className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                  item.passed
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                }`}
              >
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{item.label}</p>
                  <p className="opacity-90">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>

          {result.suggestions.length > 0 && (
            <div className="pt-1">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Sugerencias para mejorar:
              </p>
              <ul className="list-disc list-inside text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                {result.suggestions.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export const WritingPracticePanel: React.FC<Props> = ({ prompts, onWritingCompleted }) => {
  if (prompts.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 text-sm">
        No hay actividades de escritura guiada para el filtro seleccionado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {prompts.map((p) => (
        <WritingCard
          key={p.id}
          prompt={p}
          onComplete={(score) => onWritingCompleted?.(p.id, score)}
        />
      ))}
    </div>
  );
};
