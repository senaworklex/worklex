import React, { useState } from 'react';
import { BookOpen, CheckCircle2, XCircle, Sparkles, Tag } from 'lucide-react';
import {
  ReadingPassage,
  ReadingEvalResult,
  evaluateReadingPassage,
} from '../../services/practiceService';

interface Props {
  passages: ReadingPassage[];
  onPassageCompleted?: (passageId: string, score: number) => void;
}

const LEVEL_TEXT: Record<string, string> = {
  basic: 'Básico (A1–A2)',
  intermediate: 'Intermedio (B1)',
  advanced: 'Avanzado (B2)',
};

function ReadingCard({
  passage,
  onComplete,
}: {
  passage: ReadingPassage;
  onComplete: (score: number) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<ReadingEvalResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const allAnswered = passage.questions.every((q) => answers[q.id] !== undefined);

  const handleEvaluate = async () => {
    setSubmitting(true);
    try {
      const res = await evaluateReadingPassage(passage.id, answers);
      setResult(res);
      onComplete(res.score);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <article className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00324D]/10 text-[#00324D] dark:bg-sky-950/60 dark:text-sky-300">
              <BookOpen className="w-3.5 h-3.5" />
              {passage.scenario_badge}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              {LEVEL_TEXT[passage.level] || passage.level}
            </span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">{passage.title}</h3>
        </div>
      </div>

      {/* Texto técnico / escenario */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre-wrap border border-slate-700">
        {passage.passage}
      </div>

      {/* Glosario contextual */}
      {passage.glossary.length > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
            <Tag className="w-3.5 h-3.5" />
            Vocabulario clave en contexto
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {passage.glossary.map((g) => (
              <div
                key={g.term}
                className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              >
                <span className="font-bold text-[#00324D] dark:text-emerald-400">{g.term}: </span>
                <span className="text-slate-600 dark:text-slate-300">{g.meaning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preguntas de comprensión */}
      <div className="space-y-4">
        {passage.questions.map((q, qIdx) => {
          const detail = result?.details.find((d) => d.question_id === q.id);
          return (
            <div
              key={q.id}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-2.5"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {qIdx + 1}. {q.question}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const isSelected = answers[q.id] === optIdx;
                  const isRightAnswer = detail && detail.correct_index === optIdx;
                  const isWrongPicked = detail && isSelected && !detail.is_correct;

                  let style =
                    'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400';
                  if (isRightAnswer) {
                    style =
                      'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold';
                  } else if (isWrongPicked) {
                    style =
                      'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                  } else if (isSelected) {
                    style =
                      'border-[#39A900] bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-white ring-1 ring-[#39A900]';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => {
                        setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                        setResult(null);
                      }}
                      className={`text-left px-3 py-2.5 rounded-lg border text-xs sm:text-sm transition-all cursor-pointer ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {detail && (
                <p
                  className={`text-xs flex items-start gap-1.5 pt-1 ${
                    detail.is_correct
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {detail.is_correct ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{detail.explanation}</span>
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleEvaluate}
          disabled={submitting || !allAnswered}
          className="px-4 py-2 rounded-xl bg-[#39A900] hover:bg-[#2e8600] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? 'Evaluando...' : 'Evaluar comprensión'}
        </button>
        {result && (
          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
            Resultado formativo: {result.correct_count}/{result.total_questions} ({result.score}%)
          </span>
        )}
      </div>
    </article>
  );
}

export const ReadingPracticePanel: React.FC<Props> = ({ passages, onPassageCompleted }) => {
  if (passages.length === 0) {
    return (
      <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 text-sm">
        No hay lecturas técnicas para el filtro seleccionado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {passages.map((p) => (
        <ReadingCard
          key={p.id}
          passage={p}
          onComplete={(score) => onPassageCompleted?.(p.id, score)}
        />
      ))}
    </div>
  );
};
