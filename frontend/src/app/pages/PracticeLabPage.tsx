import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Code2,
  Wrench,
  Film,
  PenTool,
  Layers,
  ShieldCheck,
  Award,
  RefreshCw,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { GrammarPracticePanel } from '../components/practice/GrammarPracticePanel';
import { ReadingPracticePanel } from '../components/practice/ReadingPracticePanel';
import { WritingPracticePanel } from '../components/practice/WritingPracticePanel';
import {
  PracticeBankResponse,
  PracticeLevelId,
  PracticeProgramId,
  fetchPracticeModules,
} from '../services/practiceService';

type PracticeTab = 'grammar' | 'reading' | 'writing';

function resolvePracticeProgram(raw?: string | null): PracticeProgramId {
  const norm = (raw || '').toLowerCase();
  if (norm.includes('mecanic') || norm.includes('mecánica') || norm.includes('3520681')) return 'mecanica';
  if (norm.includes('multi') || norm.includes('2554901')) return 'multimedia';
  return 'adso';
}

export function PracticeLabPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const initialProg = resolvePracticeProgram(
    searchParams.get('program') ||
      sessionStorage.getItem('activeProgram') ||
      sessionStorage.getItem('userProgram') ||
      user?.program
  );
  const qTab = (searchParams.get('tab') || '').toLowerCase();
  const initialTab: PracticeTab =
    qTab === 'reading' || qTab === 'writing' || qTab === 'grammar' ? qTab : 'grammar';
  const qLevel = (searchParams.get('level') || '').toLowerCase();
  const initialLevel: 'all' | PracticeLevelId =
    qLevel === 'basic' || qLevel === 'intermediate' || qLevel === 'advanced' ? qLevel : 'all';

  const [program, setProgram] = useState<PracticeProgramId>(initialProg);
  const [level, setLevel] = useState<'all' | PracticeLevelId>(initialLevel);
  const [activeTab, setActiveTab] = useState<PracticeTab>(initialTab);
  const [bank, setBank] = useState<PracticeBankResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionScores, setSessionScores] = useState<Record<string, number>>({});

  const loadBank = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPracticeModules({ program, level });
      setBank(data);
    } catch (err: any) {
      setError(err?.message || 'No fue posible cargar el banco de práctica.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBank();
  }, [program, level]);

  const handleCompleted = (id: string, score: number) => {
    setSessionScores((prev) => ({
      ...prev,
      [id]: Math.max(prev[id] ?? 0, score),
    }));
  };

  const completedCount = Object.keys(sessionScores).length;
  const avgSessionScore = completedCount
    ? Math.round(
        Object.values(sessionScores).reduce((acc, s) => acc + s, 0) / completedCount,
      )
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Navbar activePath="/practice" />

      <main className="container mx-auto px-4 lg:px-8 py-6 sm:py-8 max-w-6xl space-y-6">
        {/* Hero / Aviso de independencia del examen */}
        <section className="rounded-3xl bg-gradient-to-br from-[#00324D] via-[#004166] to-[#0a5c36] text-white p-6 sm:p-8 shadow-md">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/15 text-emerald-200 border border-white/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                Práctica Formativa Independiente · No afecta tu examen diagnóstico
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Laboratorio Técnico de Gramática, Lectura y Escritura
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Fortalece tu inglés técnico SENA con retroalimentación inmediata en escenarios reales de
                <strong> ADSO (Software)</strong>, <strong>Mecánica Industrial / Taller</strong> y <strong>Producción Multimedia</strong>.
              </p>
            </div>

            <div className="flex items-center gap-3 bg-white/10 backdrop-blur-sm border border-white/15 rounded-2xl px-4 py-3 self-start lg:self-center">
              <Award className="w-8 h-8 text-emerald-300 shrink-0" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-200 font-semibold">
                  Práctica en esta sesión
                </p>
                <p className="text-lg font-extrabold">
                  {completedCount} {completedCount === 1 ? 'actividad' : 'actividades'}
                  {completedCount > 0 ? ` · ${avgSessionScore}% prom.` : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Filtros por Programa y Nivel */}
        <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Programa de Formación
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setProgram('adso')}
                className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border transition-all cursor-pointer ${
                  program === 'adso'
                    ? 'bg-[#39A900] text-white border-[#39A900] shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#39A900]'
                }`}
              >
                <Code2 className="w-4 h-4" />
                ADSO — Software
              </button>
              <button
                type="button"
                onClick={() => setProgram('mecanica')}
                className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border transition-all cursor-pointer ${
                  program === 'mecanica'
                    ? 'bg-[#39A900] text-white border-[#39A900] shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#39A900]'
                }`}
              >
                <Wrench className="w-4 h-4" />
                Mecánica / Taller
              </button>
              <button
                type="button"
                onClick={() => setProgram('multimedia')}
                className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border transition-all cursor-pointer ${
                  program === 'multimedia'
                    ? 'bg-[#39A900] text-white border-[#39A900] shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#39A900]'
                }`}
              >
                <Film className="w-4 h-4" />
                Multimedia
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Nivel CEFR
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos los niveles' },
                  { id: 'basic', label: 'Básico (A1–A2)' },
                  { id: 'intermediate', label: 'Intermedio (B1)' },
                  { id: 'advanced', label: 'Avanzado (B2)' },
                ] as const
              ).map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setLevel(lvl.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    level === lvl.id
                      ? 'bg-[#00324D] text-white border-[#00324D]'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Pestañas de módulos independientes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'grammar' as PracticeTab,
                label: 'Gramática y Estructura',
                desc: 'Sentence Building, Matching y Error ID',
                icon: <Layers className="w-5 h-5" />,
                count: bank?.counts.grammar ?? 0,
              },
              {
                id: 'reading' as PracticeTab,
                label: 'Lectura Técnica (Reading)',
                desc: 'Logs, protocolos y comprensión contextual',
                icon: <BookOpen className="w-5 h-5" />,
                count: bank?.counts.reading ?? 0,
              },
              {
                id: 'writing' as PracticeTab,
                label: 'Escritura Guiada (Writing)',
                desc: 'Redacción nivelada con rúbrica inmediata',
                icon: <PenTool className="w-5 h-5" />,
                count: bank?.counts.writing ?? 0,
              },
            ]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  active
                    ? 'border-[#39A900] bg-emerald-50/70 dark:bg-emerald-950/30 ring-2 ring-[#39A900]/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    active
                      ? 'bg-[#39A900] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {tab.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {tab.count}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tab.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Contenido activo */}
        {loading ? (
          <div className="p-12 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-4 border-[#39A900] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-500">Cargando ejercicios técnicos...</p>
          </div>
        ) : error ? (
          <div className="p-6 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{error}</p>
            <button
              type="button"
              onClick={loadBank}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar
            </button>
          </div>
        ) : bank ? (
          <section>
            {activeTab === 'grammar' && (
              <GrammarPracticePanel
                exercises={bank.grammar}
                onExerciseCompleted={handleCompleted}
              />
            )}
            {activeTab === 'reading' && (
              <ReadingPracticePanel
                passages={bank.reading}
                onPassageCompleted={handleCompleted}
              />
            )}
            {activeTab === 'writing' && (
              <WritingPracticePanel
                prompts={bank.writing}
                onWritingCompleted={handleCompleted}
              />
            )}
          </section>
        ) : null}
      </main>
    </div>
  );
}

export default PracticeLabPage;
