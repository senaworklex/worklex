import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IconBook2,
  IconPlayerPlay,
  IconSearch,
  IconPhoto,
  IconVolume,
  IconRefresh,
  IconAlertCircle,
  IconLock,
  IconBuildingStore,
} from '@tabler/icons-react';
import { Navbar } from '../components/Navbar';
import { DictionaryCard, inferThematicCategory } from '../components/DictionaryCard';
import { useAuth } from '../context/AuthContext';
import * as api from '../services/api';

const SENA_PROGRAMS = [
  { id: 'ADSO', name: 'Análisis y Desarrollo de Software', ficha: '2670142' },
  { id: 'MECANICA', name: 'Mecánica Industrial', ficha: '3520681' },
  { id: 'MULTIMEDIA', name: 'Producción Multimedia', ficha: '2554901' },
];

export function DictionaryPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userRole = (user?.role || '').toLowerCase();
  const isAdmin = userRole === 'admin' || userRole === 'superadmin';

  // Segmentación institucional por programa del usuario
  const userProgramRaw = user?.program || (typeof user?.ficha === 'string' ? user?.ficha : user?.ficha?.programa) || '';
  const userFichaCode = user?.ficha_code || (typeof user?.ficha === 'string' ? user?.ficha : user?.ficha?.code || user?.ficha?.ficha_id) || '';

  const matchedProgram = SENA_PROGRAMS.find((p) =>
    userProgramRaw.toLowerCase().includes(p.name.toLowerCase()) ||
    userProgramRaw.toLowerCase().includes(p.id.toLowerCase())
  )?.name;

  const initialProgram = isAdmin
    ? (matchedProgram || 'Análisis y Desarrollo de Software')
    : (userProgramRaw || matchedProgram || 'Análisis y Desarrollo de Software');

  const [selectedProgram, setSelectedProgram] = useState<string>(initialProgram);
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedCompetence, setSelectedCompetence] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedLetter, setSelectedLetter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [terms, setTerms] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const getCleanProgramParam = (prog: string) => {
    const p = (prog || '').toLowerCase();
    if (p.includes('mecanic') || p.includes('mecánica') || p.includes('3520681')) return 'Mecanica';
    if (p.includes('multi') || p.includes('multimedia') || p.includes('2554901')) return 'Multimedia';
    if (p.includes('adso') || p.includes('software') || p.includes('2670142')) return 'ADSO';
    return prog.split('(')[0].trim();
  };

  const getPracticeProgramSlug = (prog: string) => {
    const p = (prog || '').toLowerCase();
    if (p.includes('mecanic') || p.includes('mecánica')) return 'mecanica';
    if (p.includes('multi')) return 'multimedia';
    return 'adso';
  };

  const activeDisplayProgram = selectedProgram || userProgramRaw || 'Análisis y Desarrollo de Software';

  // Carga completa de términos del diccionario técnico
  useEffect(() => {
    let isMounted = true;
    async function loadTerms() {
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        const progParam = getCleanProgramParam(selectedProgram || userProgramRaw || 'ADSO');

        if (progParam) {
          queryParams.append('program', progParam);
        }
        if (!isAdmin && userFichaCode && selectedProgram === initialProgram) {
          queryParams.append('ficha', String(userFichaCode));
        }

        const qs = queryParams.toString();
        const url = `/dictionary/${qs ? `?${qs}` : ''}`;
        const data = await api.get<any[]>(url);

        if (isMounted) {
          const onlyWithAudio = Array.isArray(data)
            ? data.filter((t) => Boolean((t?.audio_url || t?.audioUrl || t?.audio || '').trim()))
            : [];
          setTerms(onlyWithAudio);
        }
      } catch (err) {
        console.warn('[DictionaryPage] Error cargando términos de diccionario:', err);
        if (isMounted) {
          setTerms([]);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadTerms();
    return () => {
      isMounted = false;
    };
  }, [selectedProgram, isAdmin, userProgramRaw, userFichaCode, activeDisplayProgram, initialProgram]);

  // Categorías temáticas y letras alfabéticas disponibles dinámicamente
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    terms.forEach((t) => {
      const w = t.word || t.wordId || t.name || '';
      set.add(inferThematicCategory(w, t.definition || '', t.program || activeDisplayProgram));
    });
    return Array.from(set).sort();
  }, [terms, activeDisplayProgram]);

  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    terms.forEach((t) => {
      const w = (t.word || t.wordId || t.name || '').trim();
      if (w) set.add(w[0].toUpperCase());
    });
    return Array.from(set).sort();
  }, [terms]);

  // Filtrado reactivo de términos en el cliente (búsqueda + nivel + habilidad + tema + orden alfabético)
  const filteredTerms = useMemo(() => {
    return terms
      .filter((term) => {
        const word = (term.word || term.wordId || term.name || '').toLowerCase();
        const def = (term.definition || '').toLowerCase();
        const trans = (term.spanish_translation || term.spanishTranslation || '').toLowerCase();
        const q = searchQuery.toLowerCase().trim();
        const cat = inferThematicCategory(word, def, term.program || activeDisplayProgram);

        const matchesSearch = !q || word.includes(q) || def.includes(q) || trans.includes(q);
        const matchesLevel = selectedLevel === 'all' || (term.level || '').toUpperCase() === selectedLevel.toUpperCase();
        const matchesComp =
          selectedCompetence === 'all' ||
          (term.competence || term.skill || '').toLowerCase().includes(selectedCompetence.toLowerCase());
        const matchesCat = selectedCategory === 'all' || cat === selectedCategory;
        const matchesLetter = selectedLetter === 'all' || word.startsWith(selectedLetter.toLowerCase());

        return matchesSearch && matchesLevel && matchesComp && matchesCat && matchesLetter;
      })
      .sort((a, b) => {
        const wa = (a.word || a.wordId || a.name || '').toLowerCase();
        const wb = (b.word || b.wordId || b.name || '').toLowerCase();
        return wa.localeCompare(wb);
      });
  }, [terms, searchQuery, selectedLevel, selectedCompetence, selectedCategory, selectedLetter, activeDisplayProgram]);

  const handlePracticeSkill = (tab: 'grammar' | 'reading' | 'writing', term: any) => {
    const progSlug = getPracticeProgramSlug(term?.program || activeDisplayProgram);
    const lvl = (term?.level || 'A1').toUpperCase();
    const levelSlug = lvl === 'B2' ? 'advanced' : lvl === 'B1' ? 'intermediate' : 'basic';
    navigate(`/practice?program=${progSlug}&tab=${tab}&level=${levelSlug}`);
  };

  // Contadores de cabecera (Palabras, Imágenes y Audios)
  const { totalTermsCount, totalAudiosCount, totalImagesCount } = useMemo(() => {
    return {
      totalTermsCount: filteredTerms.length,
      totalAudiosCount: filteredTerms.filter((t) => Boolean(t.audio_url || t.audioUrl || t.audio)).length,
      totalImagesCount: filteredTerms.filter((t) => Boolean(t.image_url || t.imageUrl || t.image)).length,
    };
  }, [filteredTerms]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Cabecera y Selector de Programa */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-xs font-semibold mb-2">
              <IconBook2 size={14} />
              <span>Diccionario Técnico SENA</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Vocabulario Técnico por Programa
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
              Consulta términos en inglés, definiciones, imágenes y audios de pronunciación según tu programa de formación.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SENA_PROGRAMS.map((prog) => {
              const isSelected =
                selectedProgram.toLowerCase().includes(prog.name.toLowerCase()) ||
                selectedProgram.toLowerCase().includes(prog.id.toLowerCase()) ||
                (prog.id === 'MECANICA' && selectedProgram.toLowerCase().includes('mecanic'));
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setSelectedProgram(prog.name);
                    setSelectedCategory('all');
                    setSelectedLetter('all');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200 dark:ring-emerald-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {prog.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cuadrícula de Contadores (Palabras, Imágenes y Audios) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Palabras</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalTermsCount}</p>
              <p className="text-[10px] text-slate-400">Términos disponibles</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <IconBook2 className="w-5 h-5" stroke={1.8} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Imágenes</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalImagesCount}</p>
              <p className="text-[10px] text-slate-400">Material visual del programa</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <IconPhoto className="w-5 h-5" stroke={1.8} />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Audios</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalAudiosCount}</p>
              <p className="text-[10px] text-slate-400">Audio de pronunciación</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/50 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <IconVolume className="w-5 h-5" stroke={1.8} />
            </div>
          </div>
        </div>

        {/* Sección de Términos */}
        <div className="space-y-6">
          {/* Barra de Búsqueda y Filtros */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1">
              <IconSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar término en inglés, español o definición..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-900 dark:text-white text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedLevel}
                onChange={(e) => setSelectedLevel(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">Todos los Niveles</option>
                <option value="A1">Nivel A1</option>
                <option value="A2">Nivel A2</option>
                <option value="B1">Nivel B1</option>
                <option value="B2">Nivel B2</option>
              </select>

              <select
                value={selectedCompetence}
                onChange={(e) => setSelectedCompetence(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">Todas las Habilidades</option>
                <option value="Speaking">Speaking (Oral)</option>
                <option value="Reading">Reading (Lectura)</option>
                <option value="Writing">Writing (Escritura)</option>
                <option value="Grammar">Grammar (Gramática)</option>
                <option value="Listening">Listening (Escucha)</option>
              </select>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-hidden cursor-pointer"
              >
                <option value="all">Todas las Temáticas</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {(searchQuery || selectedLevel !== 'all' || selectedCompetence !== 'all' || selectedCategory !== 'all' || selectedLetter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedLevel('all');
                    setSelectedCompetence('all');
                    setSelectedCategory('all');
                    setSelectedLetter('all');
                  }}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Limpiar filtros"
                >
                  <IconRefresh size={18} />
                </button>
              )}
            </div>
          </div>

          {/* Índice Alfabético A-Z para navegación rápida */}
          {availableLetters.length > 0 && (
            <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1.5">
                Índice A–Z:
              </span>
              <button
                type="button"
                onClick={() => setSelectedLetter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  selectedLetter === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Todas
              </button>
              {availableLetters.map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => setSelectedLetter(selectedLetter === letter ? 'all' : letter)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center ${
                    selectedLetter === letter
                      ? 'bg-[#00324D] text-white'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200/70 dark:border-slate-700'
                  }`}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}

          {/* Cuadrícula de Tarjetas o Estado Vacío Profesional */}
          {loading ? (
            <div className="py-20 text-center text-slate-500">
              <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm font-medium">Cargando diccionario técnico...</p>
            </div>
          ) : filteredTerms.length > 0 ? (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredTerms.map((term, idx) => (
                  <DictionaryCard
                    key={term.id || `${term.word}-${idx}`}
                    term={{
                      ...term,
                      program: term.program || activeDisplayProgram || 'Formación Técnica',
                    }}
                    activeProgram={activeDisplayProgram}
                    onPracticeSkill={handlePracticeSkill}
                  />
                ))}
              </div>

              {/* Botón de evaluación habilitado cuando hay términos */}
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#39A900] hover:bg-[#2e8600] text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-98"
                >
                  <IconPlayerPlay size={18} stroke={2} />
                  <span>Practicar Evaluación Técnica ({filteredTerms.length} Términos)</span>
                </button>
              </div>
            </div>
          ) : terms.length === 0 ? (
            /* EMPTY STATE ESTRICTO: Diccionario en construcción para esta ficha */
            <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-dashed border-amber-300 dark:border-amber-800/60 p-10 sm:p-14 text-center max-w-xl mx-auto space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center border border-amber-200 dark:border-amber-800">
                <IconAlertCircle className="w-8 h-8" stroke={1.8} />
              </div>

              <div className="space-y-2">
                <h3 className="font-extrabold text-slate-900 dark:text-white text-lg sm:text-xl">
                  Diccionario en construcción
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Aún no se han homologado términos para la ficha formativa{' '}
                  <strong>{userFichaCode || activeDisplayProgram || 'actual'}</strong>. El instructor a cargo debe cargar
                  el vocabulario técnico especializado correspondiente.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 text-left flex items-start gap-3">
                <IconLock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                  <strong>Evaluaciones técnicas deshabilitadas:</strong> No es posible iniciar cuestionarios adaptativos
                  hasta que exista contenido homologado para esta ficha.
                </p>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-bold text-xs cursor-not-allowed opacity-80"
                >
                  <IconLock size={16} />
                  <span>Evaluación Deshabilitada (Diccionario en construcción)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center max-w-lg mx-auto space-y-3">
              <IconBook2 className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto" stroke={1.5} />
              <h3 className="font-bold text-slate-800 dark:text-white text-base">No se encontraron términos</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No hay términos que coincidan con la búsqueda o combinación de filtros en{' '}
                <strong>{activeDisplayProgram || 'Formación Técnica'}</strong>.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default DictionaryPage;
