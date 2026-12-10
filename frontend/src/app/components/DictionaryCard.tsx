import React, { useState, useRef, useEffect } from 'react';
import {
  IconSettings,
  IconCode,
  IconMovie,
  IconVolume,
  IconPlayerPause,
  IconBook,
  IconPencil,
  IconLayersSubtract,
} from '@tabler/icons-react';
import { resolveMediaUrl, resolveOptimizedImageUrl, hasRealMinioAudio } from '../services/api';

export const getProgramTitle = (termProg?: string, selected?: string) => {
  const p = (termProg || selected || '').toLowerCase();
  if (p.includes('mecanic') || p.includes('mecánica')) return 'Mecánica Industrial';
  if (p.includes('multi') || p.includes('multimedia')) return 'Producción Multimedia';
  if (p.includes('software') || p.includes('adso')) return 'Análisis y Desarrollo de Software';
  return termProg || selected || 'Formación Técnica';
};

export function inferThematicCategory(word: string, def: string, prog: string): string {
  const txt = `${word} ${def} ${prog}`.toLowerCase();
  if (prog.toLowerCase().includes('mecanic') || prog.toLowerCase().includes('mecánica')) {
    if (/(caliper|micrometer|gauge|tolerance|vernier|measure|calibrat)/.test(txt)) return 'Medición y Precisión';
    if (/(brake|hydraulic|piston|valve|clutch|coolant|radiator|engine|overheat|oil)/.test(txt)) return 'Motor, Frenos e Hidráulica';
    if (/(multimeter|battery|alternator|voltage|sensor|spark|circuit)/.test(txt)) return 'Electricidad y Diagnóstico';
    if (/(safety|goggle|glove|disconnect|helmet|hazard)/.test(txt)) return 'Seguridad en Taller';
    return 'Herramientas y Mecanizado';
  }
  if (prog.toLowerCase().includes('multi')) {
    if (/(audio|sound|mix|voice|subtitle|wave|podcast)/.test(txt)) return 'Audio y Subtitulado';
    if (/(timeline|keyframe|render|frame|video|codec|storyboard|animat)/.test(txt)) return 'Video y Animación';
    return 'Diseño Vectorial y Color';
  }
  if (/(database|sql|table|query|key|index|schema|acid)/.test(txt)) return 'Bases de Datos';
  if (/(api|http|endpoint|cloud|network|server|docker|deploy|middleware|cache|gateway)/.test(txt)) return 'Backend, APIs y Cloud';
  if (/(auth|token|security|encrypt|vault|password|firewall)/.test(txt)) return 'Seguridad y Acceso';
  if (/(git|commit|branch|agile|test|qa|debug|refactor|bug)/.test(txt)) return 'Pruebas y Calidad';
  return 'Fundamentos de Software';
}

export interface DictionaryCardProps {
  term: {
    id?: string | number;
    word?: string;
    wordId?: string;
    name?: string;
    definition?: string;
    spanish_translation?: string;
    spanishTranslation?: string;
    synonyms?: string;
    level?: string;
    competence?: string;
    skill?: string;
    program?: string;
    ficha?: string;
    image?: string;
    imageUrl?: string;
    image_url?: string;
    audio?: string;
    audioUrl?: string;
    audio_url?: string;
  };
  activeProgram?: string;
  index?: number;
  onPlayPronunciation?: (term: any) => void;
  onVoicePractice?: (term: any) => void;
  onOpenLightbox?: (term: any) => void;
  onPracticeSkill?: (tab: 'grammar' | 'reading' | 'writing', term: any) => void;
  className?: string;
}

export function DictionaryCard({
  term,
  activeProgram,
  onPracticeSkill,
  className = '',
}: DictionaryCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const wordText = term.word || term.wordId || term.name || '';
  const rawImage = term.image_url || term.imageUrl || term.image || '';
  const imageSrc = rawImage ? resolveOptimizedImageUrl(rawImage, 480) : '';
  const rawAudio = term.audio_url || term.audioUrl || term.audio || '';

  // Determinar especialidad técnica según programa, ruta del asset o filtro activo
  const progLower = (term.program || activeProgram || '').toLowerCase();
  const rawImgLower = rawImage.toLowerCase();
  const rawAudioLower = rawAudio.toLowerCase();

  const isMecanica =
    progLower.includes('mecánica') ||
    progLower.includes('mecanic') ||
    progLower.includes('3520681') ||
    rawImgLower.includes('mecanic') ||
    rawAudioLower.includes('mecanic');

  const isMultimedia =
    progLower.includes('multimedia') ||
    progLower.includes('2554901') ||
    progLower.includes('diseño') ||
    progLower.includes('medios') ||
    rawImgLower.includes('multi') ||
    rawAudioLower.includes('multi');

  const handlePlayAudio = async () => {
    setAudioNotice(null);

    // Si ya está reproduciendo, pausar inmediatamente (toggle Play / Pause)
    if (isPlaying) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      setIsPlaying(false);
      return;
    }

    const candidateAudio = rawAudio || `${wordText.toLowerCase().replace(/\s+/g, '_')}.mp3`;
    const resolvedAudio = resolveMediaUrl(candidateAudio, 'dictionary-audios');

    // Reproducir exclusivamente el audio real almacenado en MinIO (sin voz robótica)
    if (!resolvedAudio || !(await hasRealMinioAudio(resolvedAudio))) {
      setAudioNotice('Audio no disponible en el diccionario.');
      return;
    }

    try {
      const audio = new Audio(resolvedAudio);
      audio.loop = false;
      audioRef.current = audio;
      setIsPlaying(true);

      audio.onended = () => {
        setIsPlaying(false);
        audioRef.current = null;
      };

      audio.onerror = () => {
        setIsPlaying(false);
        audioRef.current = null;
        setAudioNotice('No se pudo cargar el audio.');
      };

      await audio.play();
    } catch {
      setIsPlaying(false);
      audioRef.current = null;
      setAudioNotice('No se pudo reproducir el audio.');
    }
  };

  // Contenedor estilizado con fondo suave, inicial del término e ícono @tabler/icons-react según especialidad
  const avatarTheme = isMecanica
    ? {
        bg: 'bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-orange-500/20 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
        icon: <IconSettings size={36} stroke={1.8} className="text-amber-600 dark:text-amber-400" />,
        border: 'border-amber-200/80',
      }
    : isMultimedia
    ? {
        bg: 'bg-gradient-to-br from-indigo-500/15 via-indigo-500/5 to-purple-500/20 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
        icon: <IconMovie size={36} stroke={1.8} className="text-indigo-600 dark:text-indigo-400" />,
        border: 'border-indigo-200/80',
      }
    : {
        bg: 'bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-teal-500/20 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
        icon: <IconCode size={36} stroke={1.8} className="text-emerald-600 dark:text-emerald-400" />,
        border: 'border-emerald-200/80',
      };

  const initialLetter = (wordText || 'T').charAt(0).toUpperCase();
  const currentProgram = term.program || activeProgram || 'Formación Técnica';
  const thematicCategory = inferThematicCategory(wordText, term.definition || '', currentProgram);
  const displayImageSrc =
    imageSrc || resolveOptimizedImageUrl(`${wordText.toLowerCase().replace(/\s+/g, '_')}.png`, 480);

  return (
    <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${className}`}>
      <div>
        {/* Apoyo Visual Contextual (Foto MinIO o Ilustración Técnica Vectorial SVG) */}
        <div className="w-full h-36 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center mb-4 relative select-none">
          {!imgFailed && displayImageSrc ? (
            <img
              src={displayImageSrc}
              alt={wordText}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className={`w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 ${avatarTheme.bg}`}>
              <div className="w-12 h-12 rounded-2xl bg-white/90 dark:bg-slate-900/90 shadow-xs flex items-center justify-center border border-current/20">
                {avatarTheme.icon}
              </div>
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-md bg-white/95 dark:bg-slate-900 text-current font-bold text-[11px] flex items-center justify-center font-mono shadow-xs">
                  {initialLetter}
                </span>
                <span className="text-xs font-bold tracking-wider uppercase opacity-90 truncate max-w-[130px]">
                  {term.skill || term.competence || 'Vocabulary'}
                </span>
              </div>
            </div>
          )}

          {/* Badges de Nivel CEFR y Categoría Temática */}
          <div className="absolute top-2.5 left-2.5 right-2.5 z-10 pointer-events-none flex items-center justify-between gap-1.5">
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-xs bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-700 backdrop-blur-xs">
              {term.level || 'A1'}
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-900/70 text-white backdrop-blur-xs truncate max-w-[155px]">
              {thematicCategory}
            </span>
          </div>
        </div>

        {/* Título y Pronunciación Interactiva Play / Pause */}
        <div className="flex items-center justify-between mb-2 gap-2">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight truncate" title={wordText}>
            {wordText}
          </h3>
          <button
            type="button"
            onClick={handlePlayAudio}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isPlaying
                ? 'bg-amber-500 text-white animate-pulse shadow-xs ring-2 ring-amber-300'
                : 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400'
            }`}
            title={isPlaying ? 'Pausar pronunciación' : 'Listening: Escuchar pronunciación'}
          >
            {isPlaying ? <IconPlayerPause size={18} /> : <IconVolume size={18} />}
          </button>
        </div>

        {/* Definición */}
        {audioNotice && (
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 rounded-lg px-2.5 py-1 mb-2">
            {audioNotice}
          </p>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 mb-3 leading-relaxed">
          {term.definition || `Concepto técnico clave para formación ${currentProgram}.`}
        </p>

        {/* Traducción al Español */}
        {(term.spanish_translation || term.spanishTranslation) && (
          <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mb-3">
            ES: {term.spanish_translation || term.spanishTranslation}
          </p>
        )}

        {/* Actividades Prácticas Vinculadas por Habilidad (Reading, Writing, Gramática y Listening) */}
        {onPracticeSkill && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => onPracticeSkill('reading', term)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-[10px] font-semibold transition-colors cursor-pointer"
              title="Practicar comprensión lectora técnica de este programa"
            >
              <IconBook size={12} />
              Reading
            </button>
            <button
              type="button"
              onClick={() => onPracticeSkill('grammar', term)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 text-[10px] font-semibold transition-colors cursor-pointer"
              title="Practicar orden de frases, emparejamiento y corrección de errores"
            >
              <IconLayersSubtract size={12} />
              Gramática
            </button>
            <button
              type="button"
              onClick={() => onPracticeSkill('writing', term)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-[10px] font-semibold transition-colors cursor-pointer"
              title="Practicar escritura guiada por niveles"
            >
              <IconPencil size={12} />
              Writing
            </button>
          </div>
        )}
      </div>

      {/* Pie 100% dinámico sin textos estáticos quemados */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
        <span>
          Programa:{' '}
          <strong className="text-slate-700 dark:text-slate-300">
            {getProgramTitle(term.program, activeProgram)}
          </strong>
        </span>
        <span className="font-mono text-[10px] text-slate-400">{term.skill || term.competence || 'CEFR'}</span>
      </div>
    </div>
  );
}

export default DictionaryCard;
